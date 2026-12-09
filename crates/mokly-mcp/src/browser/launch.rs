//! Start one headless Chromium with its DevTools pipe on descriptors 3 and 4,
//! and end it with its process group and its profile folder.

use std::error::Error as StdError;
use std::ffi::OsString;
use std::io;
use std::os::fd::{OwnedFd, RawFd};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::Arc;

use mokly_platform::descriptors::pass_descriptors;
use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree, Unattached};
use tempfile::TempDir;
use tokio::io::AsyncReadExt;
use tokio::net::unix::pipe;
use tokio::task::{self, JoinHandle};

use super::capture::CaptureError;
use super::cdp::Cdp;
use super::frames::MAX_MESSAGE;

/// The descriptor that the browser reads the commands from.
const BROWSER_READS: RawFd = 3;
/// The descriptor that the browser writes the answers and the events to.
const BROWSER_WRITES: RawFd = 4;
/// The bytes of the error output of the browser that the server keeps.
const STDERR_TAIL: usize = 2048;

/// The switches of Playwright's default headless Chromium that the picture
/// needs, after the pipe and the profile folder. `scriptEnabled=false` turns
/// scripts off in each renderer process from its start, so a frame in another
/// process, such as a frame from another site or a sandboxed frame, runs no
/// script either.
const SWITCHES: [&str; 17] = [
    "--no-sandbox",
    "--hide-scrollbars",
    "--mute-audio",
    "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4,scriptEnabled=false",
    "--force-color-profile=srgb",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-default-apps",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--disable-sync",
    "--disable-breakpad",
    "--metrics-recording-only",
    "--password-store=basic",
    "--use-mock-keychain",
];

/// A started browser: its DevTools connection and the guard of its processes.
pub(super) struct Started {
    pub(super) cdp: Cdp,
    pub(super) run: BrowserRun,
}

/// Start `program` in its own process group with a private profile folder.
pub(super) fn start(
    program: &Path,
    groups: &Arc<dyn ProcessGroups>,
) -> Result<Started, CaptureError> {
    match spawn(program, groups) {
        Ok(started) => Ok(started),
        Err(source) => Err(CaptureError::Start {
            program: program.to_owned(),
            source,
        }),
    }
}

fn spawn(
    program: &Path,
    groups: &Arc<dyn ProcessGroups>,
) -> Result<Started, Box<dyn StdError + Send + Sync>> {
    let profile = tempfile::Builder::new()
        .prefix("mokly-mcp-browser-")
        .tempdir()?;
    let (browser_reads, server_writes) = io::pipe()?;
    let (server_reads, browser_writes) = io::pipe()?;
    // The command owns the browser's ends of the pipes. Its drop at the end of
    // this block closes the server's copies, so the server reads the end of
    // the pipe when the browser exits.
    let mut child = {
        let mut command = Command::new(program);
        command
            .args(arguments(profile.path()))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        groups.configure(&mut command)?;
        pass_descriptors(
            &mut command,
            vec![
                (browser_reads.into(), BROWSER_READS),
                (browser_writes.into(), BROWSER_WRITES),
            ],
        )?;
        command.spawn()?
    };
    let stderr = child.stderr.take();
    let tree = match groups.attach(child) {
        Ok(tree) => tree,
        Err(failure) => {
            let Unattached {
                mut child, source, ..
            } = failure.stop(groups.as_ref());
            let _ = child.kill();
            let _ = child.wait();
            return Err(Box::new(source));
        }
    };
    let mut run = BrowserRun {
        parts: Some(Parts {
            tree,
            profile,
            stderr: None,
        }),
    };
    let input = pipe::Receiver::from_owned_fd(OwnedFd::from(server_reads))?;
    let output = pipe::Sender::from_owned_fd(OwnedFd::from(server_writes))?;
    if let (Some(stderr), Some(parts)) = (stderr, run.parts.as_mut()) {
        let stderr = pipe::Receiver::from_owned_fd(OwnedFd::from(stderr))?;
        parts.stderr = Some(task::spawn(tail(stderr)));
    }
    Ok(Started {
        cdp: Cdp::new(Box::new(input), Box::new(output), MAX_MESSAGE),
        run,
    })
}

fn arguments(profile: &Path) -> Vec<OsString> {
    let mut profile_switch = OsString::from("--user-data-dir=");
    profile_switch.push(profile);
    let mut arguments: Vec<OsString> = [
        "--headless",
        "--remote-debugging-pipe",
        "--no-startup-window",
    ]
    .into_iter()
    .map(OsString::from)
    .collect();
    arguments.push(profile_switch);
    arguments.extend(SWITCHES.into_iter().map(OsString::from));
    arguments
}

/// The processes and the profile folder of one browser. Its drop ends them,
/// so a cancelled picture also ends its browser.
pub(super) struct BrowserRun {
    parts: Option<Parts>,
}

struct Parts {
    tree: ProcessTree,
    profile: TempDir,
    stderr: Option<JoinHandle<Vec<u8>>>,
}

impl BrowserRun {
    /// End the browser: kill its process group, wait for the root, and then
    /// delete the profile folder. Give the last line of its error output.
    pub(super) async fn end(mut self) -> Option<String> {
        let Parts {
            tree,
            profile,
            stderr,
        } = self.parts.take()?;
        let _ = task::spawn_blocking(move || stop(tree, profile)).await;
        let output = match stderr {
            Some(reader) => reader.await.unwrap_or_default(),
            None => Vec::new(),
        };
        last_line(&output)
    }
}

impl Drop for BrowserRun {
    fn drop(&mut self) {
        if let Some(Parts {
            tree,
            profile,
            stderr,
        }) = self.parts.take()
        {
            if let Some(reader) = stderr {
                reader.abort();
            }
            stop(tree, profile);
        }
    }
}

/// Kill the group, wait for the root, then delete the profile folder. The
/// tree reaps the root when it drops at the end.
fn stop(tree: ProcessTree, profile: TempDir) {
    let killed = match tree.kill() {
        Ok(()) => true,
        Err(error) => {
            tracing::warn!(%error, "could not kill the process group of the browser");
            tree.kill_root().is_ok()
        }
    };
    if killed && let Err(error) = tree.wait() {
        tracing::warn!(%error, "could not wait for the end of the browser");
    }
    if let Err(error) = profile.close() {
        tracing::warn!(%error, "could not delete the profile folder of the browser");
    }
}

/// Read the error output to its end, and keep its last bytes.
async fn tail(mut stderr: pipe::Receiver) -> Vec<u8> {
    let mut kept = Vec::new();
    let mut chunk = [0; 4096];
    loop {
        match stderr.read(&mut chunk).await {
            Ok(0) | Err(_) => return kept,
            Ok(read) => {
                kept.extend_from_slice(&chunk[..read]);
                if kept.len() > STDERR_TAIL {
                    kept.drain(..kept.len() - STDERR_TAIL);
                }
            }
        }
    }
}

/// The last line of the kept error output that holds text.
fn last_line(output: &[u8]) -> Option<String> {
    String::from_utf8_lossy(output)
        .lines()
        .map(str::trim)
        .rfind(|line| !line.is_empty())
        .map(str::to_owned)
}
