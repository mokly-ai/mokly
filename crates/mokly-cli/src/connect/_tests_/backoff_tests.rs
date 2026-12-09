//! Check retry floors, jitter bounds, and the delay reset.

use std::time::Duration;

use unimock::{MockFn, Unimock, matching};

use super::{Backoff, JitterMock};

#[test]
fn connect_backoff_doubles_caps_resets_and_obeys_retry_after() {
    let mut backoff = Backoff::default();
    let high = Unimock::new(
        JitterMock::nanos
            .each_call(matching!(_))
            .answers(&|_, max| max),
    );
    let waits = (0..8)
        .map(|_| backoff.with_jitter(&high, None).as_secs())
        .collect::<Vec<_>>();
    assert_eq!(waits, [1, 2, 4, 8, 16, 30, 30, 30]);

    let low = Unimock::new(JitterMock::nanos.each_call(matching!(_)).returns(0_u64));
    backoff.reset();
    assert_eq!(backoff.with_jitter(&low, None), Duration::from_millis(500));
    assert_eq!(
        backoff.with_jitter(&low, Some(Duration::from_secs(40))),
        Duration::from_secs(40)
    );
    assert_eq!(backoff.with_jitter(&low, None), Duration::from_secs(2));
}
