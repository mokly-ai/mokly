//! Owner-only writes and the agent pool returned by the live billing API.

use mkc_auth::runtime::Runtime;
use mkc_domain::ids::OrganizationId;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::harness::Harness;
use super::harness_data::{Principal, principal, seed_principal};
use super::review_fixes_support::{create_workspace, live_workspace};

#[test]
fn only_the_owner_sets_the_limit_and_the_admin_reads_it() {
    let Some(app) = Harness::start() else { return };
    let workspace = live_workspace(&app, "Agent overage", "evt_agentoverage");
    let member = principal("member@example.com");
    app.queries(&mut |queries| {
        seed_principal(queries, &member, "Member", app.runtime.now()).unwrap();
    });
    invite(&app, &workspace, &app.reviewer, "admin");
    invite(&app, &workspace, &member, "member");

    let billing_path = format!("/v1/workspaces/{workspace}/billing");
    let limit_path = format!("{billing_path}/agent-overage-limit");
    let updated = app.json(
        app.request(Method::PUT, &limit_path)
            .json(&json!({"limitUsd": 2_147_483_647_i32}))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(updated["plan"], "team");
    assert_eq!(updated["minutesIncluded"], 3_600);
    assert_eq!(updated["overageLimitCents"], 214_748_364_700_i64);
    assert_eq!(updated["overageMinuteMillicents"], 300);
    for actor in [&app.reviewer, &member] {
        let refused = app.json(
            app.request_as(Method::PUT, &limit_path, actor)
                .json(&json!({"limitUsd": 0}))
                .send()
                .unwrap(),
            403,
        );
        assert_eq!(refused["error"]["reason"], "permission-denied");
    }
    let admin_read = app.json(
        app.request_as(Method::GET, &billing_path, &app.reviewer)
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(admin_read["agentPool"], updated);
    assert_eq!(admin_read["manageable"], false);
    let member_read = app.json(
        app.request_as(Method::GET, &billing_path, &member)
            .send()
            .unwrap(),
        403,
    );
    assert_eq!(member_read["error"]["reason"], "permission-denied");
}

#[test]
fn free_accepts_a_whole_dollar_limit_and_rejects_invalid_amounts() {
    let Some(app) = Harness::start() else { return };
    let workspace = create_workspace(&app, "Free agent pool");
    let limit_path = format!("/v1/workspaces/{workspace}/billing/agent-overage-limit");
    let updated = app.json(
        app.request(Method::PUT, &limit_path)
            .json(&json!({"limitUsd": 9}))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(updated["plan"], "free");
    assert_eq!(updated["minutesIncluded"], 300);
    assert_eq!(updated["overageLimitCents"], json!(null));
    assert_eq!(updated.get("overageMinuteMillicents"), Some(&json!(null)));
    for value in [
        json!({"limitUsd": -1}),
        json!({"limitUsd": 0.5}),
        json!({"limitUsd": 2_147_483_648_i64}),
        json!([5]),
    ] {
        let refused = app.json(
            app.request(Method::PUT, &limit_path)
                .json(&value)
                .send()
                .unwrap(),
            400,
        );
        assert_eq!(refused["error"]["reason"], "validation-failed", "{value}");
    }
    app.queries(&mut |queries| {
        let id = OrganizationId(workspace.parse::<Uuid>().unwrap());
        assert_eq!(
            queries
                .lock_agent_billing(id)
                .unwrap()
                .unwrap()
                .overage_limit_usd,
            9
        );
    });
}

fn invite(app: &Harness, workspace: &str, principal: &Principal, role: &str) {
    let invitation = app.json(
        app.request(Method::POST, &format!("/v1/workspaces/{workspace}/members"))
            .json(&json!({"email": &principal.email, "role": role}))
            .send()
            .unwrap(),
        201,
    );
    let id = invitation["id"].as_str().unwrap();
    app.json(
        app.request_as(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/invitations/{id}/accept"),
            principal,
        )
        .send()
        .unwrap(),
        200,
    );
}
