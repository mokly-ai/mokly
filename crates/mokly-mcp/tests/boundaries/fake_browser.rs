//! A fake browser: a shell script that records its process, its profile folder
//! and a child that it starts, and then fails or waits on its pipe.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
#[cfg(not(target_os = "linux"))]
use std::process::Command;
use std::time::Duration;

use tempfile::TempDir;
use tokio::time::{Instant, sleep};

/// The last line of the error output of a fake browser that fails.
pub(super) const LAST_LINE: &str =
    "[1209/070000.000000:ERROR:fake_browser.cc(1)] The fake browser stops.";

/// The polling deadline of a state that a test waits for.
const DEADLINE: Duration = Duration::from_secs(10);

/// The time between two reads of a state that a test waits for.
const POLL: Duration = Duration::from_millis(10);

/// What the fake browser does after it records its facts.
pub(super) enum Ending {
    /// Write two lines of error output and exit 1.
    Fails,
    /// Read its DevTools pipe and never answer.
    Waits,
}

/// A fake browser in its own temporary folder.
pub(super) struct FakeBrowser {
    folder: TempDir,
}

/// What a fake browser recorded when it started.
pub(super) struct Started {
    /// The process of the browser.
    process: u32,
    /// The folder of its `--user-data-dir` argument.
    profile: PathBuf,
    /// The child that it started.
    child: u32,
}

impl FakeBrowser {
    /// Write the script with its ending, as an executable file.
    pub(super) fn write(ending: Ending) -> Self {
        let folder = tempfile::tempdir().unwrap();
        let facts = folder.path().join("started");
        let end = match ending {
            Ending::Fails => {
                format!("echo 'The fake browser starts.' >&2\necho '{LAST_LINE}' >&2\nexit 1\n")
            }
            Ending::Waits => "exec cat <&3 >/dev/null\n".to_owned(),
        };
        let script = format!(
            r#"#!/bin/sh
for argument in "$@"; do
  case "$argument" in
    --user-data-dir=*) profile="${{argument#--user-data-dir=}}" ;;
  esac
done
sleep 1000 </dev/null >/dev/null 2>&1 3>&- 4>&- &
printf '%s\n%s\n%s\n' "$$" "$profile" "$!" > '{facts}.part'
mv '{facts}.part' '{facts}'
{end}"#,
            facts = facts.display()
        );
        let browser = Self { folder };
        fs::write(browser.program(), script).unwrap();
        fs::set_permissions(browser.program(), fs::Permissions::from_mode(0o755)).unwrap();
        browser
    }

    /// The absolute path of the script, the value of `MOKLY_BROWSER`.
    pub(super) fn program(&self) -> PathBuf {
        self.folder.path().join("fake-browser")
    }

    /// Wait until the browser has recorded its facts, and read them.
    pub(super) async fn started(&self) -> Started {
        let facts = self.folder.path().join("started");
        let deadline = Instant::now() + DEADLINE;
        loop {
            if let Ok(text) = fs::read_to_string(&facts) {
                let mut lines = text.lines();
                let started = Started {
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
}

impl Started {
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
        while !gone(self.child) && Instant::now() < deadline {
            sleep(POLL).await;
        }
        assert!(
            gone(self.child),
            "the child {} of the browser runs",
            self.child
        );
    }
}

/// Whether no process has the ID, or only an exited one that waits for its
/// parent.
#[cfg(target_os = "linux")]
fn gone(process: u32) -> bool {
    fs::read_to_string(format!("/proc/{process}/stat")).map_or(true, |stat| {
        stat.rsplit_once(')')
            .and_then(|(_, fields)| fields.split_whitespace().next())
            == Some("Z")
    })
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
