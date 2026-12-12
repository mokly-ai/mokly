//! The facts that a fake browser records at its start: its process, its
//! profile folder and a child that it starts, and the check that each is gone.

use std::fs;
#[cfg(target_os = "linux")]
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
#[cfg(not(target_os = "linux"))]
use std::process::Command;
use std::time::Duration;

use tokio::time::{Instant, sleep};

/// The polling deadline of a state that a test waits for.
const DEADLINE: Duration = Duration::from_secs(10);

/// The time between two reads of a state that a test waits for.
const POLL: Duration = Duration::from_millis(10);

/// Linux errno for a process reaped after its stat file was opened.
#[cfg(target_os = "linux")]
const ESRCH: i32 = 3;

/// What a fake browser recorded when it started.
pub(super) struct Started {
    /// The process of the browser.
    process: u32,
    /// The folder of its `--user-data-dir` argument.
    profile: PathBuf,
    /// The child that it started.
    child: u32,
}

impl Started {
    /// Wait until a fake browser has written its facts to `facts`, and read
    /// them.
    pub(super) async fn wait(facts: &Path) -> Self {
        let deadline = Instant::now() + DEADLINE;
        loop {
            if let Ok(text) = fs::read_to_string(facts) {
                let mut lines = text.lines();
                let started = Self {
                    process: lines.next().unwrap().parse().unwrap(),
                    profile: PathBuf::from(lines.next().unwrap()),
                    child: lines.next().unwrap().parse().unwrap(),
                };
                assert!(started.profile.is_absolute(), "{text}");
                return started;
            }
            assert!(
                Instant::now() < deadline,
                "the fake browser did not start in {DEADLINE:?}"
            );
            sleep(POLL).await;
        }
    }

    /// Expect the browser to be gone and its profile folder deleted, and its
    /// child to be gone within the polling deadline. The child gets its kill
    /// with the browser, and the system ends it a moment later.
    pub(super) async fn expect_gone(&self) {
        assert!(gone(self.process), "the browser {} runs", self.process);
        assert!(
            !self.profile.exists(),
            "the profile folder {} exists",
            self.profile.display()
        );
        let deadline = Instant::now() + DEADLINE;
        let child_gone = loop {
            let exited = gone(self.child);
            if exited || Instant::now() >= deadline {
                break exited;
            }
            sleep(POLL).await;
        };
        assert!(child_gone, "the child {} of the browser runs", self.child);
    }
}

/// Whether the process is absent, is a zombie, or is being reaped.
#[cfg(target_os = "linux")]
fn gone(process: u32) -> bool {
    match fs::read_to_string(format!("/proc/{process}/stat")) {
        Ok(stat) => matches!(
            stat.rsplit_once(')')
                .and_then(|(_, fields)| fields.split_whitespace().next()),
            Some("Z" | "X")
        ),
        Err(error) => error.kind() == ErrorKind::NotFound || error.raw_os_error() == Some(ESRCH),
    }
}

/// Whether no process has the ID, or only an exited one that waits for its
/// parent.
#[cfg(not(target_os = "linux"))]
fn gone(process: u32) -> bool {
    let output = Command::new("ps")
        .args(["-o", "stat=", "-p", &process.to_string()])
        .output()
        .unwrap();
    let state = String::from_utf8_lossy(&output.stdout);
    state.trim().is_empty() || state.trim().starts_with('Z')
}
