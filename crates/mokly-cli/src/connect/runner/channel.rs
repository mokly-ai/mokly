//! Hand the current socket's runner channel to the embedded runner.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use async_trait::async_trait;
use mokly_link::channel::RunnerChannel;
use runner_agents::CLAUDE_VERSION;
use runner_core::protocol::codec::Message;
use runner_core::protocol::turns::Agent;
use runner_core::{Connected, Connector, Error};
use runner_transport::{Frame, Transport, error, stdio};
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;

use crate::connect::lines::Reporter;
use crate::redaction;

/// One unclaimed runner channel, replaced when the host opens a newer one.
#[derive(Default)]
pub(in crate::connect) struct ChannelSlot {
    pending: Mutex<Option<RunnerChannel>>,
    available: Notify,
}

impl ChannelSlot {
    /// Offer a channel while its socket still serves requests.
    pub(in crate::connect) fn offer(&self, socket: &CancellationToken, channel: RunnerChannel) {
        {
            let mut pending = self.pending.lock().unwrap_or_else(PoisonError::into_inner);
            if socket.is_cancelled() {
                return;
            }
            *pending = Some(channel);
        }
        self.available.notify_one();
    }

    /// Discard an unclaimed channel once its socket has ended.
    pub(in crate::connect) fn clear(&self) {
        *self.pending.lock().unwrap_or_else(PoisonError::into_inner) = None;
    }

    async fn next(&self) -> RunnerChannel {
        loop {
            let channel = self
                .pending
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .take();
            if let Some(channel) = channel {
                return channel;
            }
            self.available.notified().await;
        }
    }
}

/// Give each runner connection the next accepted channel on the link.
pub(in crate::connect) struct LinkConnector {
    /// Latest channel from the live socket.
    pub(in crate::connect) channels: Arc<ChannelSlot>,
    /// Reporter with the code and link token.
    pub(in crate::connect) reporter: Arc<Reporter>,
    /// Whether any channel of this command has sent a hello.
    pub(in crate::connect) announced: Arc<AtomicBool>,
}

#[async_trait]
impl Connector for LinkConnector {
    async fn connect(&self) -> Result<Connected, Error> {
        let RunnerChannel { reader, writer } = self.channels.next().await;
        Ok(Connected {
            transport: Box::new(HelloWatcher {
                transport: stdio::attach(reader, writer),
                reporter: self.reporter.clone(),
                announced: self.announced.clone(),
            }),
            bearer: None,
            shutdown_on_eof: false,
        })
    }
}

struct HelloWatcher {
    transport: Box<dyn Transport>,
    reporter: Arc<Reporter>,
    announced: Arc<AtomicBool>,
}

#[async_trait]
impl Transport for HelloWatcher {
    async fn send(&self, message: &Message) -> Result<(), error::Error> {
        if let Message::Hello(hello) = message
            && !self.announced.swap(true, Ordering::Relaxed)
        {
            let version = hello
                .agents
                .iter()
                .find(|offer| offer.agent == Agent::Claude);
            let status = match version {
                Some(offer) => redaction::Message::new()
                    .fixed("agent claude ")
                    .input(&offer.version)
                    .fixed(": offered"),
                None => redaction::Message::new()
                    .fixed("agent claude: not offered, needs ")
                    .fixed(CLAUDE_VERSION),
            };
            self.reporter.lines().status(status);
        }
        self.transport.send(message).await
    }

    async fn receive(&self) -> Result<Option<Frame>, error::Error> {
        self.transport.receive().await
    }
}
