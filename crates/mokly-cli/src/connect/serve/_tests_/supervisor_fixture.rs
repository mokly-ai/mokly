//! Control the child and retry waits in the shared supervisor tests.

use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use mokly_link::wire::status::ServeState;
use mokly_model::host_origin::HostOrigin;
use tokio::sync::{Semaphore, mpsc};

use crate::connect::backoff::Pause;
use crate::connect::lines::{Output, Reporter};
use crate::connect::serve::launch::{LaunchError, ServeEvent, ServeLauncher, ServeProcess};
use crate::connect::serve::select::SelectedCli;
use crate::redaction::SafeText;

#[derive(Default)]
pub(super) struct FakeLauncher {
    current: Mutex<Option<mpsc::UnboundedSender<ServeEvent>>>,
    pub(super) terminated: Arc<AtomicUsize>,
}

impl FakeLauncher {
    pub(super) fn event(&self, event: ServeEvent) {
        self.current
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .send(event)
            .unwrap();
    }
}

impl ServeLauncher for FakeLauncher {
    fn start(
        &self,
        _: &SelectedCli,
        _: &Path,
        _: &HostOrigin,
        _: Arc<Reporter>,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let (send, receive) = mpsc::unbounded_channel();
        *self.current.lock().unwrap() = Some(send);
        Ok(Box::new(FakeProcess {
            receive,
            terminated: self.terminated.clone(),
        }))
    }
}

struct FakeProcess {
    receive: mpsc::UnboundedReceiver<ServeEvent>,
    terminated: Arc<AtomicUsize>,
}

#[async_trait]
impl ServeProcess for FakeProcess {
    async fn event(&mut self) -> ServeEvent {
        self.receive.recv().await.unwrap()
    }

    async fn stop(self: Box<Self>) {
        self.terminated.fetch_add(1, Ordering::SeqCst);
    }
}

pub(super) struct Waiting {
    pub(super) durations: Mutex<Vec<Duration>>,
    pub(super) release: Semaphore,
}

impl Waiting {
    pub(super) fn new() -> Self {
        Self {
            durations: Mutex::new(Vec::new()),
            release: Semaphore::new(0),
        }
    }
}

#[async_trait]
impl Pause for Waiting {
    async fn wait(&self, delay: Duration) {
        self.durations.lock().unwrap().push(delay);
        self.release.acquire().await.unwrap().forget();
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) enum Observed {
    Stdout(String),
    Stderr(String),
    Status(ServeState),
}

#[derive(Default)]
pub(super) struct Capture(pub(super) Mutex<Vec<Observed>>);

impl Output for Capture {
    fn stdout(&self, text: &SafeText) {
        self.0
            .lock()
            .unwrap()
            .push(Observed::Stdout(text.to_string()));
    }

    fn stderr(&self, text: &SafeText) {
        self.0
            .lock()
            .unwrap()
            .push(Observed::Stderr(text.to_string()));
    }
}
