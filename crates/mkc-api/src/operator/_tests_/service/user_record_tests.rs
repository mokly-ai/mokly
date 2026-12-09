//! One account: every record its detail shows, and `not-found` for an unknown record.

#![allow(clippy::unwrap_used)]

use chrono::Duration;
use mkc_domain::ids::{GrantId, ProjectId};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::integration::{Integration, IntegrationSubject, IntegrationsMock};
use mkc_store_interface::operator::{
    OperatorReadsMock, UserGrant, UserWorkspace, WorkspaceSummary,
};
use mkc_store_interface::organization::OrganizationsMock;
use mkc_store_interface::session::SessionsMock;
use mkc_store_interface::user::{User, UsersMock};
use serde_json::{json, to_value};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::ApiError;
use crate::operator::service::OperatorApi;

use super::support::{SUBJECT, WORKSPACE, clocked, now, time};

fn summary() -> WorkspaceSummary {
    WorkspaceSummary {
        id: WORKSPACE,
        name: "Mokly Team".into(),
        slug: "mokly-team".parse().unwrap(),
        plan: Plan::Team,
    }
}

#[test]
fn a_user_detail_counts_sessions_inside_the_idle_window_and_shows_the_last_active_day() {
    let queries = Unimock::new((
        UsersMock::user
            .some_call(matching!((id) if *id == SUBJECT))
            .returns(Ok(Some(User {
                id: SUBJECT,
                email: "sam@example.com".into(),
                name: "Sam".into(),
                created_at: time(),
            }))),
        IntegrationsMock::integration
            .some_call(matching!((subject) if *subject == IntegrationSubject::User(SUBJECT)))
            .returns(Ok(Some(Integration {
                account: "samokafor".into(),
            }))),
        OperatorReadsMock::operator_last_active_on
            .some_call(matching!((id) if *id == SUBJECT))
            .returns(Ok(Some("2026-12-09".parse().unwrap()))),
        SessionsMock::active_sessions
            .some_call(matching!((id, at, seen_after)
                if *id == SUBJECT && *at == now() && *seen_after == now() - Duration::days(7)))
            .returns(Ok(2)),
        OperatorReadsMock::operator_user_workspaces
            .some_call(matching!((id) if *id == SUBJECT))
            .returns(Ok(vec![UserWorkspace {
                workspace: summary(),
                role: Role::Owner,
            }])),
        OperatorReadsMock::operator_user_grants
            .some_call(matching!((id) if *id == SUBJECT))
            .returns(Ok(vec![UserGrant {
                id: GrantId(Uuid::from_u128(5)),
                project: ProjectId(Uuid::from_u128(6)),
                project_name: "Mokly Cloud".into(),
                workspace: summary(),
                role: Role::Reviewer,
            }])),
    ));
    let workspace = json!({
        "id": "00000000-0000-0000-0000-000000000009",
        "name": "Mokly Team",
        "slug": "mokly-team",
        "plan": "team",
    });
    assert_eq!(
        to_value(clocked(queries).user(SUBJECT).unwrap()).unwrap(),
        json!({
            "id": "00000000-0000-0000-0000-000000000008",
            "email": "sam@example.com",
            "githubLogin": "samokafor",
            "createdAt": "2026-09-02T10:00:00Z",
            "lastActiveOn": "2026-12-09",
            "activeSessions": 2,
            "workspaces": [{"workspace": workspace, "role": "owner"}],
            "grants": [{
                "id": "00000000-0000-0000-0000-000000000005",
                "projectId": "00000000-0000-0000-0000-000000000006",
                "projectName": "Mokly Cloud",
                "workspace": workspace,
                "role": "reviewer",
            }],
        })
    );
}

#[test]
fn unknown_accounts_and_workspaces_are_not_found() {
    let service = clocked(Unimock::new((
        UsersMock::user
            .some_call(matching!((id) if *id == SUBJECT))
            .returns(Ok(None)),
        OrganizationsMock::organization
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(None)),
    )));
    assert!(matches!(service.user(SUBJECT), Err(ApiError::NotFound)));
    assert!(matches!(
        service.workspace(WORKSPACE),
        Err(ApiError::NotFound)
    ));
}
