//! The operator service over a store whose reads run against mocked queries.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::store::{StoreMock, Transaction};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::operator::service::OperatorService;

/// The account that the operator opens.
pub(super) const SUBJECT: UserId = UserId(Uuid::from_u128(8));
/// The workspace that the operator opens.
pub(super) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(9));

/// The creation time of each record.
pub(super) fn time() -> DateTime<Utc> {
    "2026-09-02T10:00:00Z".parse().unwrap()
}

/// The time of each read.
pub(super) fn now() -> DateTime<Utc> {
    "2026-12-10T12:00:00Z".parse().unwrap()
}

/// The service whose one read runs against `queries`, with no clock.
pub(super) fn service(queries: Unimock) -> OperatorService {
    with_clock(queries, Unimock::new(()))
}

/// The service whose one read runs against `queries`, with a clock at `now`.
pub(super) fn clocked(queries: Unimock) -> OperatorService {
    with_clock(
        queries,
        Unimock::new(RuntimeMock::now.some_call(matching!()).returns(now())),
    )
}

fn with_clock(queries: Unimock, runtime: Unimock) -> OperatorService {
    let store = Unimock::new(
        StoreMock::read
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    OperatorService {
        store: Arc::new(store),
        runtime: Arc::new(runtime),
    }
}
