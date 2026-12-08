//! Sandbox minute admission and the project detail disclosure boundary.

use std::{iter, time};

use chrono::{DateTime, Duration, Utc};
use diesel::connection::SimpleConnection;
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_domain::values::Visibility;
use mkc_store_interface::store::Callback;
use serde_json::{Value, json};
use tokio::time::timeout;
use uuid::Uuid;

use super::seed::{WORKSPACE, disconnect_installation};
use super::support::{Fixture, NOW, PROJECT, Reader, branch, branches, get, one, post};

#[tokio::test]
async fn spent_free_minutes_refuse_starts_and_messages_with_structured_data() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let session = fixture.start(Reader::Owner).await;
    spend_free_minutes(&fixture);
    let starts = [
        (
            branches(PROJECT),
            json!({"startBranch": "main", "message": "Start a branch"}),
        ),
        (
            format!("{}/sessions", branch(PROJECT, &session["agentBranchId"])),
            json!({"message": "Start a session"}),
        ),
    ];
    let send = (
        format!("{}/messages", one(PROJECT, &session)),
        json!({"body": "Continue"}),
    );
    for ((path, body), reader) in starts.iter().chain(iter::once(&send)).zip([
        Reader::NoGitHub,
        Reader::Reviewer,
        Reader::Member,
    ]) {
        let error = fixture
            .response(post(reader, path, body.clone()), 403)
            .await;
        assert_eq!(error["error"]["reason"], "permission-denied");
        let error = fixture
            .response(post(Reader::Owner, path, body.clone()), 400)
            .await;
        assert_eq!(error["error"]["reason"], "agent-minutes-spent");
        assert_eq!(error["error"]["code"], "failed-precondition");
        assert_eq!(error["error"]["data"], spent_free_fact());
    }
    let unchanged = fixture
        .response(get(Some(Reader::Owner), &one(PROJECT, &session)), 200)
        .await;
    assert_eq!(unchanged["lastSequence"], 1);

    fixture
        .store
        .transaction(&mut Callback(&mut disconnect_installation))
        .unwrap();
    for (path, body) in &starts {
        let error = fixture
            .response(post(Reader::Owner, path, body.clone()), 403)
            .await;
        assert_eq!(error["error"]["reason"], "permission-denied");
    }
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut project = queries.project(PROJECT)?.unwrap();
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        }))
        .unwrap();
    for (path, body) in &starts {
        let error = fixture
            .response(post(Reader::Owner, path, body.clone()), 400)
            .await;
        assert_eq!(error["error"]["reason"], "plan-required");
    }
}

#[tokio::test]
async fn only_eligible_starters_read_spent_minutes_while_pool_writes_are_locked() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    fixture.start(Reader::Owner).await;
    project_reads_with_locked_pool(&fixture, Value::Null).await;
    spend_free_minutes(&fixture);
    project_reads_with_locked_pool(&fixture, spent_free_fact()).await;
}

async fn project_reads_with_locked_pool(fixture: &Fixture, eligible: Value) {
    let mut lock = fixture.connection();
    lock.batch_execute(
        "BEGIN; SELECT id FROM organizations FOR UPDATE; LOCK TABLE agent_pool_periods IN SHARE MODE",
    )
    .unwrap();
    let by_id = format!("/v1/projects/{PROJECT}");
    let by_slug = "/v1/workspaces/by-slug/agents/projects/product";
    let reads = async {
        for path in [by_id.as_str(), by_slug] {
            for (reader, expected) in [
                (Some(Reader::Member), &eligible),
                (Some(Reader::DirectMember), &eligible),
                (Some(Reader::Reviewer), &Value::Null),
                (Some(Reader::NoGitHub), &Value::Null),
                (None, &Value::Null),
            ] {
                let project = fixture.response(get(reader, path), 200).await;
                assert_eq!(project.get("agentMinutesSpent"), Some(expected), "{path}");
            }
        }
    };
    let result = timeout(time::Duration::from_secs(30), reads).await;
    lock.batch_execute("ROLLBACK").unwrap();
    result.expect("project reads must complete while the locks are held");
}

fn spend_free_minutes(fixture: &Fixture) {
    let now = NOW.parse::<DateTime<Utc>>().unwrap();
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            DatabaseEntitlements::default()
                .charge_sandbox_time(
                    queries,
                    Uuid::now_v7(),
                    WORKSPACE,
                    Uuid::now_v7(),
                    now - Duration::minutes(300),
                    now,
                )
                .unwrap();
            Ok(())
        }))
        .unwrap();
}

fn spent_free_fact() -> Value {
    json!({"plan": "free", "resetsAt": "2027-01-01T00:00:00Z", "minutes": 300})
}
