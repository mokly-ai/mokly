//! Start each browser of the server in the sandbox of Chromium, and without
//! it where the sandbox cannot start.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_platform::processes::ProcessGroups;
use serde::de::IgnoredAny;
use url::Url;

use super::capture::{CaptureError, ServerProcess};
use super::cdp::CdpError;
use super::commands::Command;
use super::environment::browser_environment;
use super::launch::{self, Started};
use super::slots::PictureSlot;
use super::switches::Sandbox;

/// The cause of the warning when the server runs as root.
const AS_ROOT: &str = "the server runs as root";

/// The cause of the warning when the browser in the sandbox stopped with no
/// error line.
const STOPPED: &str = "the browser in the sandbox stopped before it answered";

/// Starts the browsers of one run of the server.
pub(super) struct Launcher {
    groups: Arc<dyn ProcessGroups>,
    /// The variables that each browser gets.
    environment: Vec<(OsString, OsString)>,
    /// The server runs as root, where Chromium refuses its sandbox.
    root: bool,
    /// The checkout that gets no file of a browser.
    checkout: Option<PathBuf>,
    /// The browsers of the rest of the run start without the sandbox.
    without_sandbox: AtomicBool,
}

/// How the start of one browser ended.
enum Start {
    /// The browser answered its first DevTools command.
    Answered(Box<Started>),
    /// The browser stopped before it answered, with its error line.
    Stopped(Option<String>),
}

impl Launcher {
    /// Own the processes of each browser with `groups`, and give each browser
    /// the variables of `server` that it needs.
    pub(super) fn new(groups: Arc<dyn ProcessGroups>, server: ServerProcess) -> Self {
        Self {
            groups,
            environment: browser_environment(server.environment),
            root: server.root,
            checkout: server.checkout,
            without_sandbox: AtomicBool::new(false),
        }
    }

    /// Start a browser for the picture of `document` that has answered its
    /// first DevTools command.
    ///
    /// The browser starts in the sandbox, unless the server runs as root or
    /// the sandbox is off for the run. When a browser in the sandbox stops
    /// before it answers, a browser without the sandbox starts in its place.
    /// When that one answers, the sandbox is off for the rest of the run, and
    /// the server writes one warning with the cause. When it stops too, the
    /// picture fails with its error line, and the next picture tries the
    /// sandbox again. A browser without the sandbox reaches only the origin
    /// of `document`. Each browser holds `slot` until it has ended.
    pub(super) async fn start(
        &self,
        program: &Path,
        document: &Url,
        slot: &PictureSlot,
    ) -> Result<Started, CaptureError> {
        let sandbox = self.sandbox();
        let cause = match self.answer(program, sandbox, document, slot).await? {
            Start::Answered(started) => return Ok(*started),
            Start::Stopped(line) if sandbox == Sandbox::On => line,
            Start::Stopped(line) => return Err(stopped(program, line)),
        };
        match self.answer(program, Sandbox::Off, document, slot).await? {
            Start::Answered(started) => {
                self.turn_off(cause.as_deref().unwrap_or(STOPPED));
                Ok(*started)
            }
            Start::Stopped(line) => Err(stopped(program, line)),
        }
    }

    /// The sandbox of the next browser: off as root, where Chromium refuses
    /// it, and off after a browser without it answered in its place.
    fn sandbox(&self) -> Sandbox {
        if self.root {
            self.turn_off(AS_ROOT);
        }
        if self.without_sandbox.load(Ordering::Relaxed) {
            Sandbox::Off
        } else {
            Sandbox::On
        }
    }

    /// Turn the sandbox off for the rest of the run. Only the first call
    /// writes the warning, with its cause.
    fn turn_off(&self, cause: &str) {
        if !self.without_sandbox.swap(true, Ordering::Relaxed) {
            tracing::warn!("The picture browser runs without Chromium's sandbox: {cause}.");
        }
    }

    /// Start one browser for the picture of `document`, and send it its first
    /// DevTools command.
    async fn answer(
        &self,
        program: &Path,
        sandbox: Sandbox,
        document: &Url,
        slot: &PictureSlot,
    ) -> Result<Start, CaptureError> {
        let mut started = launch::start(
            program,
            &self.groups,
            &self.environment,
            self.checkout.as_deref(),
            sandbox,
            document,
            slot,
        )?;
        match started
            .cdp
            .call::<IgnoredAny>(None, &Command::Version {})
            .await
        {
            Ok(IgnoredAny) => Ok(Start::Answered(Box::new(started))),
            Err(CdpError::Closed) => Ok(Start::Stopped(started.run.end().await)),
            Err(source) => {
                started.run.end().await;
                Err(CaptureError::Picture { source })
            }
        }
    }
}

/// The error of a browser that stopped before it answered.
fn stopped(program: &Path, line: Option<String>) -> CaptureError {
    CaptureError::Stopped {
        program: program.to_owned(),
        line,
    }
}
