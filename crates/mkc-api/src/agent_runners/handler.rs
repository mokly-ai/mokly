//! Receive committed runner events and send waiting commands on one link channel.

use std::sync::Arc;

use futures_util::future::BoxFuture;
use mkc_store_pg::runner::RunnerStores;
use mokly_link::channel::RunnerChannel;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::ids::CommandId;
use runner_receiver::transport::stdio;
use runner_receiver::{Error, Received, Receiver, StoredEvent};
use tokio::sync::Notify;
use uuid::Uuid;

use crate::connect::link::{HeldLink, RunnerHandler};

use super::acceptance::LinkAcceptance;
use super::pump::CommandPump;
use super::queue::CommandQueue;
use super::seal::CommandSeal;
use super::sender::RunnerSender;
use super::wakes::RunnerWakes;

#[derive(Clone)]
pub(super) struct LinkRunnerHandler {
    pub(super) stores: Arc<dyn RunnerStores>,
    pub(super) queue: Arc<dyn CommandQueue>,
    pub(super) seal: Arc<dyn CommandSeal>,
    pub(super) wakes: Arc<RunnerWakes>,
    pub(super) receipt_wake: Arc<Notify>,
}

impl RunnerHandler for LinkRunnerHandler {
    fn serve(&self, link: HeldLink, channel: RunnerChannel) -> BoxFuture<'static, ()> {
        Box::pin(self.clone().serve_channel(link, channel))
    }
}

impl LinkRunnerHandler {
    async fn serve_channel(self, link: HeldLink, channel: RunnerChannel) {
        let HeldLink {
            link_id,
            sandbox_id,
            ..
        } = link;
        let transport = stdio::attach(channel.reader, channel.writer);
        let store = self.stores.bind(sandbox_id);
        let mut receiver = match Receiver::accept(transport, None, store, &LinkAcceptance).await {
            Ok(receiver) => receiver,
            Err(error) => {
                tracing::warn!(%link_id, %sandbox_id, %error, "runner channel accept failed");
                return;
            }
        };
        tracing::info!(%link_id, %sandbox_id, "runner channel accepted");
        let _end = ChannelEnd {
            link_id,
            sandbox_id,
        };
        let registration = self.wakes.register(sandbox_id);
        let sender: Arc<dyn RunnerSender> = Arc::new(receiver.commands());
        let pump = CommandPump {
            sandbox: sandbox_id,
            queue: self.queue,
            seal: self.seal,
            sender: sender.clone(),
        };
        tokio::select! {
            result = receive(&mut receiver, sender.as_ref(), &self.receipt_wake) => {
                if let Err(error) = result {
                    tracing::warn!(%link_id, %sandbox_id, %error, "runner channel receive failed");
                }
            }
            () = pump.run(registration.subscribe()) => {}
        }
    }
}

async fn receive(
    receiver: &mut Receiver,
    sender: &dyn RunnerSender,
    receipt_wake: &Notify,
) -> Result<(), Error> {
    while let Some(received) = receiver.next().await {
        let Received::Event(delivery) = received? else {
            continue;
        };
        receipt_wake.notify_one();
        let StoredEvent::Builtin(envelope) = delivery.event else {
            continue;
        };
        if let BuiltinEvent::SecretRequest(request) = envelope.event {
            let command_id = match CommandId::new(format!("deny-{}", request.request_id.as_str())) {
                Ok(id) => id,
                Err(error) => return Err(Error::CommandEncoding(error)),
            };
            sender.deny_secret(command_id, &request).await?;
        }
    }
    Ok(())
}

struct ChannelEnd {
    link_id: Uuid,
    sandbox_id: Uuid,
}

impl Drop for ChannelEnd {
    fn drop(&mut self) {
        tracing::info!(link_id = %self.link_id, sandbox_id = %self.sandbox_id, "runner channel ended");
    }
}

#[cfg(test)]
#[path = "_tests_/handler_tests.rs"]
mod tests;
