//! The operator check admits only listed accounts, and each operator read logs IDs only.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::BTreeMap;
use std::fmt;
use std::io;
use std::sync::{Arc, Mutex};

use chrono::{DateTime, Duration, Utc};
use mkc_auth::error;
use mkc_auth::runtime::hash;
use mkc_auth::service::{AuthenticatorMock, Identity};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::session::Session;
use mkc_store_interface::user::User;
use tracing::field::{Field, Visit};
use tracing::{Event, Subscriber};
use tracing_subscriber::layer::{Context, Layer, SubscriberExt};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::ApiError;
use crate::operation::Operation;

use super::{Operator, OperatorAccess, OperatorGate, OperatorTargets};

const OPERATOR: UserId = UserId(Uuid::from_u128(7));

fn identity(email: &str) -> Identity {
    let now: DateTime<Utc> = "2026-12-09T09:00:00Z".parse().unwrap();
    Identity {
        session: Session {
            token_hash: hash("session"),
            user_id: OPERATOR,
            csrf_token: "csrf".to_owned(),
            created_at: now,
            expires_at: now + Duration::days(30),
            last_seen_at: now,
        },
        user: User {
            id: OPERATOR,
            email: email.to_owned(),
            name: "Operator".to_owned(),
            created_at: now,
        },
    }
}

/// The authentication answer for the session credential.
type Answer = fn() -> error::Result<Identity>;

/// A gate whose authentication answers the session credential with `answer`.
fn gate(answer: Answer) -> OperatorGate {
    OperatorGate {
        auth: Arc::new(Unimock::new(
            AuthenticatorMock::authenticate
                .some_call(matching!("session"))
                .answers_arc(Arc::new(move |_, _| answer())),
        )),
        operators: "operator@example.com".parse().unwrap(),
    }
}

#[test]
fn a_listed_account_is_admitted_as_itself() {
    let admitted = gate(|| Ok(identity("Operator@Example.com")))
        .admit(Some("session"))
        .map(|operator| operator.user);
    assert_eq!(admitted.ok(), Some(OPERATOR));
}

#[test]
fn every_other_caller_gets_not_found() {
    let signed_out = OperatorGate {
        auth: Arc::new(Unimock::new(())),
        operators: "operator@example.com".parse().unwrap(),
    };
    assert!(matches!(signed_out.admit(None), Err(ApiError::NotFound)));
    let callers: [(&str, Answer); 3] = [
        ("unknown or revoked session", || {
            Err(error::Error::Unauthenticated)
        }),
        ("expired session", || Err(error::Error::SessionExpired)),
        ("account not on the list", || {
            Ok(identity("member@example.com"))
        }),
    ];
    for (caller, answer) in callers {
        assert!(
            matches!(gate(answer).admit(Some("session")), Err(ApiError::NotFound)),
            "{caller}"
        );
    }
}

#[test]
fn an_authentication_failure_stays_internal() {
    let failed = gate(|| {
        Err(error::Error::internal(io::Error::other(
            "database unavailable",
        )))
    });
    assert!(matches!(
        failed.admit(Some("session")),
        Err(ApiError::Internal(_))
    ));
}

/// The fields of each captured event, by name, as debug text.
#[derive(Clone, Default)]
struct Logs(Arc<Mutex<Vec<BTreeMap<&'static str, String>>>>);

impl<S: Subscriber> Layer<S> for Logs {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        let mut fields = Fields::default();
        event.record(&mut fields);
        self.0.lock().unwrap().push(fields.0);
    }
}

#[derive(Default)]
struct Fields(BTreeMap<&'static str, String>);

impl Visit for Fields {
    fn record_debug(&mut self, field: &Field, value: &dyn fmt::Debug) {
        self.0.insert(field.name(), format!("{value:?}"));
    }
}

fn logged(targets: OperatorTargets) -> Vec<BTreeMap<&'static str, String>> {
    let logs = Logs::default();
    let subscriber = tracing_subscriber::registry().with(logs.clone());
    tracing::subscriber::with_default(subscriber, || {
        Operator { user: OPERATOR }.log_read(Operation::GetWorkspace, targets);
    });
    logs.0.lock().unwrap().clone()
}

#[test]
fn an_operator_read_logs_the_operator_the_operation_and_the_targets_only() {
    let user = UserId(Uuid::from_u128(8));
    let workspace = OrganizationId(Uuid::from_u128(9));
    let read = BTreeMap::from([
        ("message", "operator read".to_owned()),
        (
            "operator",
            "00000000-0000-0000-0000-000000000007".to_owned(),
        ),
        ("operation", "GetWorkspace".to_owned()),
    ]);
    let mut opened = read.clone();
    opened.insert(
        "target_user",
        "00000000-0000-0000-0000-000000000008".to_owned(),
    );
    opened.insert(
        "target_workspace",
        "00000000-0000-0000-0000-000000000009".to_owned(),
    );
    assert_eq!(logged(OperatorTargets::default()), vec![read]);
    assert_eq!(
        logged(OperatorTargets {
            user: Some(user),
            workspace: Some(workspace),
        }),
        vec![opened]
    );
}
