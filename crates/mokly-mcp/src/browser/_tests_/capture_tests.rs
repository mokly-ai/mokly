//! The texts of the browser errors that a picture can give.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::io;
use std::path::PathBuf;

use url::Url;

use crate::browser::cdp::CdpError;

use super::CaptureError;

#[test]
fn each_browser_error_gives_its_tool_error_text() {
    let program = PathBuf::from("/usr/bin/chromium");
    let start = CaptureError::Start {
        program: program.clone(),
        source: Box::new(io::Error::new(
            io::ErrorKind::NotFound,
            io::Error::from_raw_os_error(2),
        )),
    };
    let url = Url::parse("http://127.0.0.1:4173/static/page/index.html").unwrap();
    for (error, text) in [
        (
            start,
            "The browser /usr/bin/chromium could not start: No such file or directory (os error 2).",
        ),
        (
            CaptureError::Stopped {
                program: program.clone(),
                line: Some("ERROR: no display".into()),
            },
            "The browser /usr/bin/chromium stopped before it answered: ERROR: no display.",
        ),
        (
            CaptureError::Stopped {
                program,
                line: None,
            },
            "The browser /usr/bin/chromium stopped before it answered: no output.",
        ),
        (
            CaptureError::Load {
                url,
                error_text: "net::ERR_CONNECTION_REFUSED".into(),
            },
            "The browser could not load http://127.0.0.1:4173/static/page/index.html: net::ERR_CONNECTION_REFUSED.",
        ),
        (
            CaptureError::Picture {
                source: CdpError::Failed {
                    message: "'Page.nothing' wasn't found".into(),
                },
            },
            "The browser could not make the picture: 'Page.nothing' wasn't found.",
        ),
        (
            CaptureError::Picture {
                source: CdpError::TooLarge,
            },
            "The browser could not make the picture: a message of the browser passed 64 MiB.",
        ),
    ] {
        assert_eq!(error.message(), text);
    }
}
