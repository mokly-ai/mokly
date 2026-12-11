//! The dispatcher with the real operator check, its router, and the read fixtures.

#![allow(clippy::unwrap_used)]

use std::net::SocketAddr;
use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::Request;
use chrono::{DateTime, Duration, Utc};
use mkc_auth::error;
use mkc_auth::runtime::hash;
use mkc_auth::service::{AuthenticatorMock, Identity};
use mkc_config::proxy::TrustedProxies;
use mkc_domain::client_origins::AdmittedOrigins;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::session::Session;
use mkc_store_interface::user::User;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::dispatch::ApiDispatcher;
use crate::operator::overview_views::{
    BillingCounts, BuildCounts, DailyRow, Overview, PeopleCounts, PlanCount, WorkspaceCounts,
};
use crate::operator::user_views::{UserDetail, UserRow, WorkspaceRef};
use crate::operator::workspace_views::{WorkspaceDetail, WorkspaceRow};
use crate::operator_access::OperatorGate;
use crate::payload::Page;
use crate::router::{RouterBuilder, RouterFactory};

/// The listed operator's account.
pub(super) const OPERATOR: UserId = UserId(Uuid::from_u128(7));
/// The operator's email, which no log line may carry.
pub(super) const OPERATOR_EMAIL: &str = "operator@example.com";
/// The account that an operator opens.
pub(super) const SUBJECT: UserId = UserId(Uuid::from_u128(8));
/// The workspace that an operator opens.
pub(super) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(9));

pub(super) fn time() -> DateTime<Utc> {
    "2026-09-02T10:00:00Z".parse().unwrap()
}

fn identity(email: &str) -> Identity {
    Identity {
        session: Session {
            token_hash: hash("session"),
            user_id: OPERATOR,
            csrf_token: "csrf".into(),
            created_at: time(),
            expires_at: time() + Duration::days(30),
            last_seen_at: time(),
        },
        user: User {
            id: OPERATOR,
            email: email.into(),
            name: "Operator".into(),
            created_at: time(),
        },
    }
}

/// Session credentials name their caller: `operator`, `member`, `expired`, or anything
/// else for an unknown or revoked session.
fn authenticate(credential: &str) -> error::Result<Identity> {
    match credential {
        "operator" => Ok(identity(OPERATOR_EMAIL)),
        "member" => Ok(identity("member@example.com")),
        "expired" => Err(error::Error::SessionExpired),
        _ => Err(error::Error::Unauthenticated),
    }
}

/// A dispatcher with the real operator check over the given operator reads.
pub(super) fn dispatcher(reads: Unimock) -> ApiDispatcher {
    ApiDispatcher {
        builds: Arc::new(Unimock::new(())),
        health: Arc::new(Unimock::new(())),
        viewer: Arc::new(Unimock::new(())),
        auth: Arc::new(Unimock::new(())),
        platform: Arc::new(Unimock::new(())),
        github: None,
        billing: None,
        access: Arc::new(Unimock::new(())),
        preview_hash_slots: Default::default(),
        connect: Arc::new(Unimock::new(())),
        operator_gate: Arc::new(OperatorGate {
            auth: Arc::new(Unimock::new(
                AuthenticatorMock::authenticate
                    .each_call(matching!(_))
                    .answers(&|_, credential| authenticate(credential)),
            )),
            operators: OPERATOR_EMAIL.parse().unwrap(),
        }),
        operator: Arc::new(reads),
    }
}

/// The API router over that dispatcher.
pub(super) fn router(reads: Unimock) -> Router {
    RouterFactory {
        trusted_proxies: TrustedProxies::default(),
        dispatcher: Arc::new(dispatcher(reads)),
        upload: Arc::new(Unimock::new(())),
        live: Arc::new(Unimock::new(())),
        link: Arc::new(Unimock::new(())),
        origins: AdmittedOrigins::new("https://app.example.com".into(), false),
        billing_configured: false,
    }
    .build()
    .unwrap()
}

/// A `GET` of `path` with the session credential, if any.
pub(super) fn get(path: &str, credential: Option<&str>) -> Request<Body> {
    let mut builder = Request::builder()
        .method("GET")
        .uri(path)
        .header("x-request-id", "operator-read");
    if let Some(credential) = credential {
        builder = builder.header("cookie", format!("mkc_session={credential}"));
    }
    let mut request = builder.body(Body::empty()).unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo("127.0.0.1:1234".parse::<SocketAddr>().unwrap()));
    request
}

pub(super) fn overview() -> Overview {
    Overview {
        people: PeopleCounts {
            users: 2,
            sign_ups_7_days: 1,
            sign_ups_30_days: 2,
            active_30_days: 1,
            active_90_days: 2,
        },
        workspaces: WorkspaceCounts {
            plans: vec![PlanCount {
                plan: Plan::Free,
                workspaces: 1,
            }],
            projects: 0,
            publications: 0,
        },
        builds: BuildCounts {
            published: 0,
            failed: 0,
            timed_out: 0,
            cancelled: 0,
            superseded: 0,
        },
        billing: BillingCounts {
            subscriptions: 0,
            editor_seats: 0,
            collaborator_seats: 0,
            stored_bytes: 0,
        },
        history: vec![DailyRow {
            day: "2026-09-01".parse().unwrap(),
            users: 2,
            sign_ups: 1,
            builds: 0,
            active_30_days: 1,
            workspaces: 1,
            projects: 0,
            publications: 0,
            stored_bytes: 0,
        }],
    }
}

pub(super) fn user_page() -> Page<UserRow> {
    Page {
        items: vec![UserRow {
            id: SUBJECT,
            email: "sam@example.com".into(),
            github_login: Some("samokafor".into()),
            created_at: time(),
            last_active_on: None,
            workspace_count: 1,
        }],
        next_cursor: Some("7b7d".into()),
    }
}

pub(super) fn user_detail() -> UserDetail {
    UserDetail {
        id: SUBJECT,
        email: "sam@example.com".into(),
        github_login: None,
        created_at: time(),
        last_active_on: None,
        active_sessions: 1,
        workspaces: Vec::new(),
        grants: Vec::new(),
    }
}

pub(super) fn workspace_page() -> Page<WorkspaceRow> {
    let workspace = workspace_ref();
    Page {
        items: vec![WorkspaceRow {
            id: workspace.id,
            name: workspace.name,
            slug: workspace.slug,
            plan: workspace.plan,
            member_count: 1,
            project_count: 0,
            created_at: time(),
        }],
        next_cursor: None,
    }
}

pub(super) fn workspace_detail() -> WorkspaceDetail {
    let workspace = workspace_ref();
    WorkspaceDetail {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        plan: workspace.plan,
        created_at: time(),
        stripe_customer_id: None,
        subscription: None,
        editor_seats: 1,
        collaborator_seats: 0,
        members: Vec::new(),
        github_accounts: Vec::new(),
        projects: Vec::new(),
        builds: Vec::new(),
        publications: Vec::new(),
    }
}

fn workspace_ref() -> WorkspaceRef {
    WorkspaceRef {
        id: WORKSPACE,
        name: "Fieldnotes".into(),
        slug: "fieldnotes".parse().unwrap(),
        plan: Plan::Free,
    }
}
