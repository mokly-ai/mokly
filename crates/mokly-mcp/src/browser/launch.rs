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
use mokly_platform::private_directory::{self, Outside};
use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree, Unattached};
use tempfile::TempDir;
use tokio::net::unix::pipe;
use tokio::task::{self, JoinHandle};
use url::Url;

use super::capture::CaptureError;
use super::cdp::Cdp;
use super::error_output::{error_line, tail};
use super::frames::MAX_MESSAGE;
use super::slots::PictureSlot;
use super::switches::{Sandbox, arguments};
use super::temporary_folder;

/// The variable that names the temporary folder of a program.
const TMPDIR: &str = "TMPDIR";
/// The variable that Chromium on macOS reads in place of `TMPDIR`.
const MAC_TMPDIR: &str = "MAC_CHROMIUM_TMPDIR";
/// The descriptor that the browser reads the commands from.
const BROWSER_READS: RawFd = 3;
/// The descriptor that the browser writes the answers and the events to.
const BROWSER_WRITES: RawFd = 4;

/// A started browser: its DevTools connection, the guard of its processes,
/// and whether it runs in the sandbox of Chromium.
pub(super) struct Started {
    pub(super) cdp: Cdp,
    pub(super) run: BrowserRun,
    pub(super) sandbox: Sandbox,
}

/// Start `program` in its own process group with a private profile folder,
/// with only the variables of `environment`, for the picture of `document`.
/// The browser writes no temporary file into `checkout`, and it holds `slot`
/// until it has ended.
pub(super) fn start(
    program: &Path,
    groups: &Arc<dyn ProcessGroups>,
    environment: &[(OsString, OsString)],
    checkout: Option<&Path>,
    sandbox: Sandbox,
    document: &Url,
    slot: &PictureSlot,
) -> Result<Started, CaptureError> {
    match spawn(
        program,
        groups,
        environment,
        checkout,
        sandbox,
        document,
        slot,
    ) {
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
    environment: &[(OsString, OsString)],
    checkout: Option<&Path>,
    sandbox: Sandbox,
    document: &Url,
    slot: &PictureSlot,
) -> Result<Started, Box<dyn StdError + Send + Sync>> {
    let Outside {
        directory: profile,
        root,
    } = profile_folder(checkout)?;
    let inside = temporary_folder::make(profile.path())?;
    let (browser_reads, server_writes) = io::pipe()?;
    let (server_reads, browser_writes) = io::pipe()?;
    // The command owns the browser's ends of the pipes. Its drop at the end of
    // this block closes the server's copies, so the server reads the end of
    // the pipe when the browser exits.
    let mut child = {
        let mut command = Command::new(program);
        command
            .args(arguments(profile.path(), sandbox, document))
            .env_clear()
            .envs(environment.iter().map(|(name, value)| (name, value)))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        // The browser also writes temporary files of its own. A relative or an
        // empty `TMPDIR` would put them into the working directory.
        let named =
            root != tempfile::env::temp_dir() || environment.iter().any(|(name, _)| name == TMPDIR);
        if let Some(temporary) = inside.or(named.then_some(root)) {
            if cfg!(target_os = "macos") {
                command.env(MAC_TMPDIR, &temporary);
            }
            command.env(TMPDIR, temporary);
        }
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
            slot: slot.clone(),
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
        sandbox,
    })
}

/// Make the profile folder outside `checkout`, or in the default temporary folder
/// when the server works in no checkout.
fn profile_folder(checkout: Option<&Path>) -> io::Result<Outside> {
    const PREFIX: &str = "mokly-mcp-browser-";
    if let Some(checkout) = checkout {
        return private_directory::create_outside(checkout, PREFIX);
    }
    let root = tempfile::env::temp_dir();
    Ok(Outside {
        directory: private_directory::create(&root, PREFIX)?,
        root,
    })
}

/// The processes, the profile folder and the picture slot of one browser. Its
/// drop ends them, so a cancelled picture also ends its browser.
pub(super) struct BrowserRun {
    parts: Option<Parts>,
}

struct Parts {
    tree: ProcessTree,
    profile: TempDir,
    stderr: Option<JoinHandle<Vec<u8>>>,
    slot: PictureSlot,
}

impl BrowserRun {
    /// End the browser: kill its process group, wait for the root, delete the
    /// profile folder, and then free the slot. A drop of this future does not
    /// stop that work. Give the error line of the browser's error output.
    pub(super) async fn end(mut self) -> Option<String> {
        let Parts {
            tree,
            profile,
            stderr,
            slot,
        } = self.parts.take()?;
        let _ = task::spawn_blocking(move || stop(tree, profile, slot)).await;
        let output = match stderr {
            Some(reader) => reader.await.unwrap_or_default(),
            None => Vec::new(),
        };
        error_line(&output)
    }
}

impl Drop for BrowserRun {
    fn drop(&mut self) {
        if let Some(Parts {
            tree,
            profile,
            stderr,
            slot,
        }) = self.parts.take()
        {
            if let Some(reader) = stderr {
                reader.abort();
            }
            stop(tree, profile, slot);
        }
    }
}

/// Kill the group, wait for the root, then delete the profile folder. At the
/// end, the slot is free and the drop of the tree reaps the root.
fn stop(tree: ProcessTree, profile: TempDir, _slot: PictureSlot) {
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
