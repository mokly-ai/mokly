//! Values that Mokly measures or binds and terminal lines print as computed
//! parts: elapsed times, clock times, and the Serve URL.

use std::fmt;
use std::net::SocketAddr;
use std::time::Duration;

use chrono::NaiveTime;

use crate::redaction::Computed;

/// An elapsed time in the form of the one-shot phase lines: whole
/// milliseconds under one second, tenths of a second under one minute, and
/// minutes and seconds after that, such as `2ms`, `4.9s`, or `2m 03s`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct PhaseDuration(pub Duration);

impl fmt::Display for PhaseDuration {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = self.0;
        if value.as_secs() == 0 {
            write!(
                formatter,
                "{}ms",
                value.as_micros().saturating_add(500) / 1_000
            )
        } else if value.as_secs() < 60 {
            write!(formatter, "{:.1}s", value.as_secs_f64())
        } else {
            write!(
                formatter,
                "{}m {:02}s",
                value.as_secs() / 60,
                value.as_secs() % 60
            )
        }
    }
}

/// The text is digits, a decimal point, and fixed units that Mokly writes
/// from a duration that it measured.
impl Computed for PhaseDuration {}

/// An elapsed time in the form of Serve's right-aligned time column: rounded
/// milliseconds under one second, tenths of a second under one minute, and
/// minutes and seconds after that, such as `312ms`, `4.9s`, or `2m 03s`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ServeDuration(pub Duration);

impl fmt::Display for ServeDuration {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = self.0;
        if value < Duration::from_secs(1) {
            write!(formatter, "{:.0}ms", value.as_secs_f64() * 1000.0)
        } else if value < Duration::from_secs(60) {
            write!(formatter, "{:.1}s", value.as_secs_f64())
        } else {
            write!(
                formatter,
                "{}m {:02}s",
                value.as_secs() / 60,
                value.as_secs() % 60
            )
        }
    }
}

/// The text is digits, a decimal point, and fixed units that Mokly writes
/// from a duration that it measured.
impl Computed for ServeDuration {}

/// A local clock time in the `HH:MM:SS` form of Serve's watch lines.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ClockTime(pub NaiveTime);

impl fmt::Display for ClockTime {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}", self.0.format("%H:%M:%S"))
    }
}

/// The text is two-digit hours, minutes, and seconds that chrono writes from
/// the time of the clock.
impl Computed for ClockTime {}

/// The loopback URL that Serve listens at: `http://` and the bound address.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ServeUrl(pub SocketAddr);

impl fmt::Display for ServeUrl {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "http://{}", self.0)
    }
}

/// The text is the fixed scheme and a socket address, which the standard
/// library writes from numbers, as for [`SocketAddr`].
impl Computed for ServeUrl {}

#[cfg(test)]
#[path = "_tests_/computed_values_tests.rs"]
mod computed_values_tests;
