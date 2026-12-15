//! Own the channels of one socket and use the current serve address.

use std::sync::Arc;

use futures_util::future::BoxFuture;
use http::{Request, Response};
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::machine::MachineHandler;
use tokio_util::sync::CancellationToken;

use super::forward::{self, Source};
use super::runner::channel::ChannelSlot;
use super::serve::supervisor::ServeAddress;

/// Route the screen and runner requests of one live socket.
pub(super) struct Handler {
    address: ServeAddress,
    runner: Arc<ChannelSlot>,
    socket: CancellationToken,
}

impl Handler {
    /// Share addresses and runner channels across the sockets of this run.
    pub(super) fn new(
        address: ServeAddress,
        runner: Arc<ChannelSlot>,
        socket: CancellationToken,
    ) -> Self {
        Self {
            address,
            runner,
            socket,
        }
    }
}

impl MachineHandler for Handler {
    fn screen(&self, request: Request<LinkBody>) -> BoxFuture<'static, Response<LinkBody>> {
        let address = self.address.get();
        Box::pin(forward::request(address, request, Source::Link))
    }

    fn runner(&self, channel: RunnerChannel) {
        self.runner.offer(&self.socket, channel);
    }
}
