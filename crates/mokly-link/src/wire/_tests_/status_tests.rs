//! The literal wire encodings of the supported status updates.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use super::{ServeSource, ServeState, StatusLine};

#[test]
fn encodes_each_status_line_with_one_terminal_lf() {
    for (line, expected) in [
        (
            StatusLine::Serve(ServeState::Starting),
            "{\"type\":\"serve\",\"state\":\"starting\"}\n",
        ),
        (
            StatusLine::Serve(ServeState::Ready {
                source: ServeSource::Checkout,
                version: "0.14.0".into(),
            }),
            "{\"type\":\"serve\",\"state\":\"ready\",\"source\":\"checkout\",\"version\":\"0.14.0\"}\n",
        ),
        (
            StatusLine::Serve(ServeState::Stopped {
                retry_in_seconds: 3,
            }),
            "{\"type\":\"serve\",\"state\":\"stopped\",\"retryInSeconds\":3}\n",
        ),
        (
            StatusLine::Branch(Some("topic".into())),
            "{\"type\":\"branch\",\"branch\":\"topic\"}\n",
        ),
        (
            StatusLine::Branch(None),
            "{\"type\":\"branch\",\"branch\":null}\n",
        ),
        (StatusLine::Goodbye, "{\"type\":\"goodbye\"}\n"),
    ] {
        assert_eq!(
            line.encode().unwrap().as_ref(),
            expected.as_bytes(),
            "{line:?}"
        );
    }
}
