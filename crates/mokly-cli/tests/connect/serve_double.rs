//! Control Serve start, readiness, failure, and shutdown from the tests.

use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;

use async_trait::async_trait;
use mokly_cli::connect::lines::Reporter;
use mokly_cli::connect::serve::launch::{LaunchError, ServeEvent, ServeLauncher, ServeProcess};
use mokly_cli::connect::serve::select::SelectedCli;
use mokly_model::host_origin::HostOrigin;
use tokio::sync::{mpsc, oneshot};

pub(super) struct Launch(pub(super) mpsc::UnboundedSender<Started>);

impl ServeLauncher for Launch {
    fn start(
        &self,
        _: &SelectedCli,
        _: &Path,
        _: &HostOrigin,
        _: Arc<Reporter>,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let (events, receiver) = mpsc::unbounded_channel();
        let (stopping, stopped) = oneshot::channel();
        let (release, done) = oneshot::channel();
        self.0
            .send(Started {
                events,
                stopped,
                release,
            })
            .unwrap_or_else(|_| panic!("observe serve start"));
        Ok(Box::new(FakeServe {
            events: receiver,
            stopping,
            done,
        }))
    }
}

pub(super) struct Started {
    events: mpsc::UnboundedSender<ServeEvent>,
    pub(super) stopped: oneshot::Receiver<()>,
    pub(super) release: oneshot::Sender<()>,
}

impl Started {
    pub(super) fn ready(&self, address: SocketAddr) {
        self.events.send(ServeEvent::Ready(address)).unwrap();
    }

    pub(super) fn crash(&self) {
        self.events.send(crashed()).unwrap();
    }

    pub(super) async fn finish(self) {
        self.stopped.await.unwrap();
        self.release.send(()).unwrap();
    }
}

struct FakeServe {
    events: mpsc::UnboundedReceiver<ServeEvent>,
    stopping: oneshot::Sender<()>,
    done: oneshot::Receiver<()>,
}

#[async_trait]
impl ServeProcess for FakeServe {
    async fn event(&mut self) -> ServeEvent {
        self.events.recv().await.unwrap_or_else(crashed)
    }

    async fn stop(self: Box<Self>) {
        let _ = self.stopping.send(());
        let _ = self.done.await;
    }
}

fn crashed() -> ServeEvent {
    ServeEvent::Exited {
        success: false,
        error: None,
    }
}
