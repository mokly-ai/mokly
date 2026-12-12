//! Dispatch rechecks access after the API accepts waiting messages.

use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl};
use mkc_db::schema::agent_sessions::agent_session_messages;
use mkc_db::schema::agent_turns::agent_turns;
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use serde_json::json;
use uuid::Uuid;

use crate::agent_turns::dispatch;
use crate::api_transaction;

use super::fixture_records::{id, now};
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, get, one, post};
use super::turn_stop_support::{TurnPasses, assert_waiting, queued_ids, write};

#[derive(Clone, Copy)]
enum LostAccess {
    Reviewer,
    Removed,
    Free,
}

#[tokio::test]
async fn dispatch_fails_waiting_messages_after_the_starter_becomes_a_reviewer() {
    check_dispatch(
        LostAccess::Reviewer,
        "permission-denied",
        "The starter needs member access to the project.",
    )
    .await;
}

#[tokio::test]
async fn dispatch_fails_waiting_messages_after_the_starter_is_removed() {
    check_dispatch(
        LostAccess::Removed,
        "permission-denied",
        "The starter needs member access to the project.",
    )
    .await;
}

#[tokio::test]
async fn dispatch_fails_waiting_messages_after_a_private_project_moves_to_free() {
    check_dispatch(
        LostAccess::Free,
        "plan-required",
        "Private projects require a Team plan.",
    )
    .await;
}

async fn check_dispatch(loss: LostAccess, code: &str, message: &str) {
    let fixture = Fixture::new().expect("turn dispatch tests require Postgres");
    let starter = Reader::Member;
    if matches!(loss, LostAccess::Removed | LostAccess::Free) {
        write(&fixture, |queries| {
            set_plan(queries, Plan::Team)?;
            let mut project = queries.project(PROJECT)?.unwrap();
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        });
    }
    let session = fixture.start(starter).await;
    let session_id = id(&session["id"]);
    let path = one(PROJECT, &session);
    let messages = format!("{path}/messages");
    let second = fixture
        .response(
            post(starter, &messages, json!({"body": "Change the title"})),
            201,
        )
        .await;
    assert_waiting(&fixture, session_id, 2);

    let before = api_transaction::run(
        fixture.store.as_ref(),
        false,
        "change the starter's access",
        |queries| {
            let member = queries
                .members(WORKSPACE)?
                .into_iter()
                .find(|member| member.user_id == Some(starter.id()))
                .unwrap();
            match loss {
                LostAccess::Reviewer => {
                    let mut reviewer = member.clone();
                    reviewer.role = Role::Reviewer;
                    queries.save_member(&reviewer)?;
                }
                LostAccess::Removed => queries.delete_member(member.id)?,
                LostAccess::Free => set_plan(queries, Plan::Free)?,
            }
            Ok(member)
        },
    )
    .unwrap();
    fixture.finish_sandbox_starts();
    let candidate = api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read dispatch candidates",
        |queries| Ok(queries.agent_dispatch_candidates(now())?),
    )
    .unwrap();
    let [candidate] = candidate.as_slice() else {
        unreachable!("expected one dispatch candidate");
    };
    assert_eq!(candidate.session, session_id);
    let failed_turn = Uuid::from_u128(10_000);
    let passes = TurnPasses::new(&fixture, now());
    dispatch::run(
        fixture.store.as_ref(),
        passes.turns.as_ref(),
        *candidate,
        now(),
        failed_turn,
    )
    .unwrap();

    let events = format!("{path}/events");
    let page = fixture
        .response(get(Some(Reader::Owner), &events), 200)
        .await;
    let items = page["items"].as_array().unwrap();
    let kinds: Vec<_> = items
        .iter()
        .map(|entry| entry["kind"].as_str().unwrap())
        .collect();
    assert_eq!(kinds, ["message", "message", "turn", "turn-end"]);
    assert_eq!(items[2]["turnId"], json!(failed_turn));
    assert_eq!(
        items[2]["messageIds"],
        json!([items[0]["messageId"], second["messageId"]])
    );
    assert_eq!(items[3]["turnId"], json!(failed_turn));
    assert_eq!(items[3]["state"], "failed");
    assert_eq!(items[3]["error"], json!({"code": code, "message": message}));
    assert_eq!(
        agent_turns::table
            .count()
            .get_result::<i64>(&mut fixture.connection())
            .unwrap(),
        0
    );
    assert_eq!(
        queued_ids(&fixture, candidate.sandbox),
        Vec::<String>::new()
    );
    assert_waiting(&fixture, session_id, 0);
    let assignments = agent_session_messages::table
        .filter(agent_session_messages::session_id.eq(session_id))
        .select(agent_session_messages::turn_id)
        .load::<Option<Uuid>>(&mut fixture.connection())
        .unwrap();
    assert_eq!(assignments, [Some(failed_turn); 2]);
    let read = fixture.response(get(Some(Reader::Owner), &path), 200).await;
    assert_eq!(read["activity"], "idle");
    write(&fixture, |queries| {
        queries.lock_agent_session_plan(WORKSPACE)?;
        let sandboxes = queries.lock_unpaused_agent_sandboxes(WORKSPACE, now())?;
        assert_eq!(
            sandboxes
                .iter()
                .map(|sandbox| (sandbox.id, sandbox.busy))
                .collect::<Vec<_>>(),
            [(candidate.sandbox, false)]
        );
        match loss {
            LostAccess::Reviewer => queries.save_member(&before),
            LostAccess::Removed => queries.insert_member(&before),
            LostAccess::Free => set_plan(queries, Plan::Team),
        }
    });

    let later = fixture
        .response(
            post(starter, &messages, json!({"body": "Change the subtitle"})),
            201,
        )
        .await;
    let page = fixture
        .response(get(Some(Reader::Owner), &events), 200)
        .await;
    let items = page["items"].as_array().unwrap();
    let [_, _, _, _, sent, turn] = items.as_slice() else {
        unreachable!("expected one new message and one turn");
    };
    assert_eq!(sent["messageId"], later["messageId"]);
    assert_eq!(turn["kind"], "turn");
    assert_eq!(turn["messageIds"], json!([later["messageId"]]));
    assert_eq!(
        queued_ids(&fixture, candidate.sandbox),
        [format!("turn-{}", turn["turnId"].as_str().unwrap())]
    );
    let read = fixture.response(get(Some(starter), &path), 200).await;
    assert_eq!(read["activity"], "running");
}

fn set_plan(queries: &mut dyn Queries, plan: Plan) -> Result<()> {
    let mut workspace = queries.organization(WORKSPACE)?.unwrap();
    workspace.plan = plan;
    queries.save_organization(&workspace)
}
