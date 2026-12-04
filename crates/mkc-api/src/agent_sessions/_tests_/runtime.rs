//! Controlled time and branch name entropy for the Postgres API fixture.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::support::NOW;

pub(super) fn test_runtime(collide: bool) -> Unimock {
    let names = AtomicU64::new(0);
    Unimock::new((
        RuntimeMock::secret
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let next = names.fetch_add(1, Ordering::SeqCst);
                let number = if collide && next == 1 { 0 } else { next };
                Ok(format!("{number:016x}{number:048x}"))
            })),
        RuntimeMock::now
            .each_call(matching!())
            .returns(NOW.parse::<DateTime<Utc>>().unwrap()),
        RuntimeMock::id
            .each_call(matching!())
            .answers(&|_| Uuid::now_v7()),
    ))
}
