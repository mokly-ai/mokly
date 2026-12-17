//! Control the simulated serve process and its paused retry wait.

use std::future::pending;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use mokly_link::wire::status::ServeSource;
use mokly_link::wire::{Branch, CliVersion};
use mokly_model::host_origin::HostOrigin;
use tokio::sync::{mpsc, oneshot};
use unimock::{MockFn, Unimock, matching};

use crate::connect::backoff::Pause;
use crate::connect::checkout::{BranchValue, LocalCheckout};
use crate::connect::lines::{Output, Reporter};
use crate::connect::serve::launch::{LaunchError, ServeEvent, ServeLauncher, ServeProcess};
use crate::connect::serve::select::{CliProbeMock, SelectedCli};
use crate::host::protocol_capture::Capture;
use crate::host::settings::Settings;
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::super::{Prepared, Services};

pub(super) struct Fixture {
    launcher: Launcher,
    probe: Unimock,
    reporter: Arc<Reporter>,
}

impl Fixture {
    pub(super) fn new(output: &Capture) -> (Self, mpsc::UnboundedReceiver<Started>) {
        Self::with_stderr(output, None)
    }

    pub(super) fn with_stderr(
        output: &Capture,
        stderr: Option<Arc<Mutex<Vec<String>>>>,
    ) -> (Self, mpsc::UnboundedReceiver<Started>) {
        let (starts, started) = mpsc::unbounded_channel();
        let fixture = Self {
            launcher: Launcher {
                starts,
                output: output.clone(),
            },
            probe: Unimock::new(
                CliProbeMock::candidate
                    .each_call(matching!(_, _))
                    .returns(None::<PathBuf>),
            ),
            reporter: Arc::new(Reporter::new(
                Arc::new(Terminal { stderr }),
                Style {
                    mode: Mode::Plain,
                    color: false,
                    ascii: false,
                    columns: 80,
                },
                Redactor::default(),
            )),
        };
        (fixture, started)
    }

    pub(super) fn services(&self) -> Services<'_> {
        Services {
            launcher: &self.launcher,
            probe: &self.probe,
            checkout_reader: Arc::new(Unimock::new(())),
            serve_pause: &Paused,
            branch_pause: &Paused,
            reporter: &self.reporter,
        }
    }
}

pub(super) fn prepared() -> Prepared {
    Prepared {
        settings: Settings {
            host_origin: "app://example".parse().unwrap(),
            state: "/state".into(),
        },
        checkout: LocalCheckout {
            root: "/checkout".into(),
            config: "/checkout/mokly.config.json".into(),
            branch: BranchValue::Named(Branch::new("main").unwrap()),
            head_file: "/checkout/.git/HEAD".into(),
            head_contents: Some(b"ref: refs/heads/main\n".to_vec()),
        },
        bundled: SelectedCli {
            executable: "/bin/mokly".into(),
            source: ServeSource::Bundled,
            version: CliVersion::new("1.2.3").unwrap(),
        },
    }
}

pub(super) fn start_request(send: &mpsc::Sender<Vec<u8>>) {
    send.try_send(br#"{"type":"start-serve","id":"a"}"#.to_vec())
        .unwrap();
}

struct Terminal {
    stderr: Option<Arc<Mutex<Vec<String>>>>,
}

impl Output for Terminal {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected terminal stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        let capture = self
            .stderr
            .as_ref()
            .unwrap_or_else(|| panic!("unexpected terminal stderr: {text}"));
        capture.lock().unwrap().push(text.to_string());
    }
}

struct Paused;

#[async_trait]
impl Pause for Paused {
    async fn wait(&self, _: Duration) {
        pending().await
    }
}

struct Launcher {
    starts: mpsc::UnboundedSender<Started>,
    output: Capture,
}

pub(super) struct Started {
    events: mpsc::UnboundedSender<ServeEvent>,
    pub(super) goodbye_at_stop: oneshot::Receiver<Vec<String>>,
    pub(super) release: oneshot::Sender<()>,
    pub(super) dropped: oneshot::Receiver<()>,
}

impl Started {
    pub(super) fn event(&self, event: ServeEvent) {
        self.events.send(event).unwrap();
    }
}

impl ServeLauncher for Launcher {
    fn start(
        &self,
        _: &SelectedCli,
        _: &Path,
        _: &HostOrigin,
        _: Arc<Reporter>,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let (events, receive) = mpsc::unbounded_channel();
        let (stopping, goodbye_at_stop) = oneshot::channel();
        let (release, done) = oneshot::channel();
        let (on_drop, dropped) = oneshot::channel();
        self.starts
            .send(Started {
                events,
                goodbye_at_stop,
                release,
                dropped,
            })
            .unwrap_or_else(|_| panic!("observe serve start"));
        Ok(Box::new(FakeServe {
            receive,
            stopping: Some(stopping),
            done,
            on_drop: Some(on_drop),
            output: self.output.clone(),
        }))
    }
}

struct FakeServe {
    receive: mpsc::UnboundedReceiver<ServeEvent>,
    stopping: Option<oneshot::Sender<Vec<String>>>,
    done: oneshot::Receiver<()>,
    on_drop: Option<oneshot::Sender<()>>,
    output: Capture,
}

#[async_trait]
impl ServeProcess for FakeServe {
    async fn event(&mut self) -> ServeEvent {
        self.receive.recv().await.unwrap()
    }

    async fn stop(mut self: Box<Self>) {
        self.stopping
            .take()
            .unwrap()
            .send(self.output.snapshot())
            .unwrap();
        let _ = (&mut self.done).await;
    }
}

impl Drop for FakeServe {
    fn drop(&mut self) {
        let _ = self.on_drop.take().unwrap().send(());
    }
}
