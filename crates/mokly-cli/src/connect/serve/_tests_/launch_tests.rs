//! Check how a Serve report qualifies the stderr block from a failed exit.

use std::os::unix::process::ExitStatusExt;
use std::process::ExitStatus;

use super::{ChildExit, ReportOutcome, ServeEvent};

#[test]
fn connect_serve_exit_keeps_only_an_attributed_error() {
    let error = "[mokly/git-failed] Git exited with status 128: fatal: Needed a single revision";
    for (report, expected) in [
        (ReportOutcome::Failed, Some(error)),
        (ReportOutcome::KnownState, None),
        (ReportOutcome::NoState, Some(error)),
    ] {
        let exit = ChildExit {
            status: Some(ExitStatus::from_raw(1 << 8)),
            error: Some(error.to_owned()),
        };
        assert_eq!(
            ServeEvent::exited(exit, report),
            ServeEvent::Exited {
                success: false,
                error: expected.map(str::to_owned),
            },
            "{report:?}"
        );
    }
}
