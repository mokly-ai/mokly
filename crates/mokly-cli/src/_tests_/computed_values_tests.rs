//! Computed values keep the exact text of the terminal lines that print them.

use std::time::Duration;

use super::PhaseDuration;

#[test]
fn durations_round_milliseconds_and_keep_minutes_and_seconds() {
    for (input, expected) in [
        (Duration::from_micros(1500), "2ms"),
        (Duration::from_millis(4900), "4.9s"),
        (Duration::from_secs(123), "2m 03s"),
    ] {
        assert_eq!(PhaseDuration(input).to_string(), expected);
    }
}
