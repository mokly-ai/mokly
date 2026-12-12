//! Send and start refusals through the session routes.

use mkc_domain::values::{Role, Visibility};
use mkc_store_interface::store::Callback;
use serde_json::json;

use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, action, branches, get, one, post};
use super::turn_routes_tests::{add_login, keys, remove_login};

#[tokio::test]
async fn a_reviewer_starter_cannot_send_but_can_stop() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let starter = Reader::Member;
    let session = fixture.start(starter).await;
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut member = queries
                .members(WORKSPACE)?
                .into_iter()
                .find(|member| member.user_id == Some(starter.id()))
                .unwrap();
            member.role = Role::Reviewer;
            queries.save_member(&member)
        }))
        .unwrap();
    let path = one(PROJECT, &session);
    let response = fixture
        .response(
            post(
                starter,
                &format!("{path}/messages"),
                json!({"body": "Change the title"}),
            ),
            403,
        )
        .await;
    assert_eq!(response["error"]["reason"], "permission-denied");
    fixture
        .response(action(starter, &format!("{path}/stop")), 204)
        .await;
    let read = fixture.response(get(Some(starter), &path), 200).await;
    assert_eq!(read["activity"], "idle");
}

#[tokio::test]
async fn a_private_project_on_free_refuses_sends() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let starter = Reader::Owner;
    let session = fixture.start(starter).await;
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut project = queries.project(PROJECT)?.unwrap();
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        }))
        .unwrap();
    let path = one(PROJECT, &session);
    let response = fixture
        .response(
            post(
                starter,
                &format!("{path}/messages"),
                json!({"body": "Change the title"}),
            ),
            400,
        )
        .await;
    assert_eq!(response["error"]["reason"], "plan-required");
}

#[tokio::test]
async fn unavailable_login_refuses_a_send_and_spent_minutes_take_precedence() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let starter = Reader::Owner;
    let session = fixture.start(starter).await;
    remove_login(&fixture);
    let path = format!("{}/messages", one(PROJECT, &session));
    let error = fixture
        .response(
            post(starter, &path, json!({"body": "Change the title"})),
            400,
        )
        .await;
    assert_eq!(error["error"]["reason"], "agent-login-required");
    assert_eq!(
        error["error"]["data"],
        json!({"plan": "free", "creditsSpent": false, "resetsAt": null})
    );
    fixture.spend_free_minutes();
    let error = fixture
        .response(
            post(starter, &path, json!({"body": "Change the title"})),
            400,
        )
        .await;
    assert_eq!(error["error"]["reason"], "agent-minutes-spent");
}

#[tokio::test]
async fn a_missing_key_ring_disables_the_branch_sandbox_operations() {
    let fixture =
        Fixture::with_agent_logins(Vec::new(), false).expect("turn route tests require Postgres");
    let configuration = fixture.response(get(None, "/v1/configuration"), 200).await;
    assert_eq!(configuration["branchSandboxes"], false);
    let error = fixture
        .response(
            post(
                Reader::Owner,
                &branches(PROJECT),
                json!({"startBranch": "main", "message": "First message"}),
            ),
            503,
        )
        .await;
    assert_eq!(error["error"]["reason"], "operation-unavailable");
}
