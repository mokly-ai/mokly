//! One workspace: its records and counts, and no publication content.

#![allow(clippy::unwrap_used)]

use chrono::Duration;
use mkc_domain::ids::{BuildId, InstallationId, ProjectId, PublicationId, UserId};
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::billing_customer::{BillingCustomer, BillingCustomersMock};
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::billing_subscription::{BillingSubscription, BillingSubscriptionsMock};
use mkc_store_interface::build_state::BuildState;
use mkc_store_interface::github_installation::{GitHubInstallationsMock, Installation};
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::member::{Member, MembersMock};
use mkc_store_interface::operator::{
    OperatorReadsMock, WorkspaceBuild, WorkspaceProject, WorkspacePublication,
};
use mkc_store_interface::organization::{Organization, OrganizationsMock, SeatCounts};
use mkc_store_interface::publication::PublicationState;
use serde_json::{json, to_value};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::operator::service::OperatorApi;

use super::support::{SUBJECT, WORKSPACE, service, time};

fn installation(id: u128, active: bool, connected: bool) -> Installation {
    Installation {
        id: InstallationId(Uuid::from_u128(id)),
        github_id: id as i64,
        app_id: 1,
        organization_id: Some(WORKSPACE),
        account_id: 1,
        account_name: format!("account-{id}"),
        account_kind: AccountKind::Organization,
        manage_url: "https://github.com/settings/installations/1".into(),
        active,
        connected,
        updated_at: time(),
    }
}

fn member(id: u128, user: Option<UserId>, role: Role) -> Member {
    Member {
        id: Uuid::from_u128(id).into(),
        organization_id: WORKSPACE,
        user_id: user,
        email: format!("member-{id}@example.com"),
        role,
        version: 1,
        expires_at: user.is_none().then(time),
    }
}

#[test]
fn a_workspace_detail_holds_its_records_and_no_publication_content() {
    let project = ProjectId(Uuid::from_u128(6));
    let queries = Unimock::new((
        OrganizationsMock::organization
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(Some(Organization {
                id: WORKSPACE,
                name: "Mokly Team".into(),
                slug: "mokly-team".parse().unwrap(),
                version: 3,
                created_at: time(),
                plan: Plan::Team,
            }))),
        BillingCustomersMock::billing_customer
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(Some(BillingCustomer {
                organization_id: WORKSPACE,
                provider_customer_id: "cus_mokly_team".into(),
                trial_used_at: None,
                created_at: time(),
                version: 1,
            }))),
        BillingSubscriptionsMock::billing_subscription
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(Some(BillingSubscription {
                organization_id: WORKSPACE,
                provider_subscription_id: "sub_mokly_team".into(),
                status: SubscriptionStatus::Active,
                current_period_end: Some(time() + Duration::days(30)),
                trial_end: None,
                cancel_at_period_end: false,
                payment_failed_at: None,
                payment_updated_at: None,
                updated_at: time(),
                seats_checked_at: None,
                version: 1,
            }))),
        OrganizationsMock::seat_counts
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(SeatCounts {
                editors: 2,
                collaborators: 1,
            })),
        MembersMock::members
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(vec![
                member(1, Some(SUBJECT), Role::Owner),
                member(2, None, Role::Member),
            ])),
        GitHubInstallationsMock::github_installations
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(vec![
                installation(1, true, true),
                installation(2, false, true),
                installation(3, true, false),
            ])),
        OperatorReadsMock::operator_projects
            .some_call(matching!((id) if *id == WORKSPACE))
            .returns(Ok(vec![WorkspaceProject {
                id: project,
                name: "Mokly Cloud".into(),
                repository: "mokly-ai/mokly-cloud".into(),
                visibility: Visibility::Private,
                last_published_at: Some(time()),
            }])),
        OperatorReadsMock::operator_builds
            .some_call(matching!((id, 10) if *id == WORKSPACE))
            .returns(Ok(vec![WorkspaceBuild {
                id: BuildId(Uuid::from_u128(11)),
                project,
                branch: "main".into(),
                pull_request: Some(7),
                head_sha: "a".repeat(40),
                state: BuildState::TimedOut,
                created_at: time(),
            }])),
        OperatorReadsMock::operator_publications
            .some_call(matching!((id, 10) if *id == WORKSPACE))
            .returns(Ok(vec![WorkspacePublication {
                id: PublicationId(Uuid::from_u128(12)),
                project,
                branch: None,
                pull_request: None,
                head_sha: None,
                state: PublicationState::Uploading,
                created_at: time(),
            }])),
    ));
    let detail = to_value(service(queries).workspace(WORKSPACE).unwrap()).unwrap();
    let project = "00000000-0000-0000-0000-000000000006";
    assert_eq!(
        detail,
        json!({
            "id": "00000000-0000-0000-0000-000000000009",
            "name": "Mokly Team",
            "slug": "mokly-team",
            "plan": "team",
            "createdAt": "2026-09-02T10:00:00Z",
            "stripeCustomerId": "cus_mokly_team",
            "subscription": {
                "status": "active",
                "trialEnd": null,
                "currentPeriodEnd": "2026-10-02T10:00:00Z",
                "cancelAtPeriodEnd": false,
                "paymentFailedAt": null,
            },
            "editorSeats": 2,
            "collaboratorSeats": 1,
            "members": [{
                "userId": "00000000-0000-0000-0000-000000000008",
                "email": "member-1@example.com",
                "role": "owner",
            }],
            "githubAccounts": [
                {"id": "00000000-0000-0000-0000-000000000001", "account": "account-1",
                 "accountKind": "organization", "state": "connected"},
                {"id": "00000000-0000-0000-0000-000000000002", "account": "account-2",
                 "accountKind": "organization", "state": "suspended"},
            ],
            "projects": [{
                "id": project,
                "name": "Mokly Cloud",
                "repository": "mokly-ai/mokly-cloud",
                "visibility": "private",
                "lastPublishedAt": "2026-09-02T10:00:00Z",
            }],
            "builds": [{
                "id": "00000000-0000-0000-0000-00000000000b",
                "projectId": project,
                "branch": "main",
                "pullRequest": 7,
                "headSha": "a".repeat(40),
                "state": "timed-out",
                "createdAt": "2026-09-02T10:00:00Z",
            }],
            "publications": [{
                "id": "00000000-0000-0000-0000-00000000000c",
                "projectId": project,
                "branch": null,
                "pullRequest": null,
                "headSha": null,
                "state": "uploading",
                "createdAt": "2026-09-02T10:00:00Z",
            }],
        })
    );
}
