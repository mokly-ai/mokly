//! Own the channels of one socket and use the current serve address.

use std::sync::{Mutex, PoisonError};

use futures_util::future::BoxFuture;
use http::{Request, Response};
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::machine::MachineHandler;

use super::forward;
use super::serve::supervisor::ServeAddress;

pub(super) struct Handler {
    address: ServeAddress,
    runner: Mutex<Option<RunnerChannel>>,
}

impl Handler {
    pub(super) fn new(address: ServeAddress) -> Self {
        Self {
            address,
            runner: Mutex::new(None),
        }
    }
}

impl MachineHandler for Handler {
    fn screen(&self, request: Request<LinkBody>) -> BoxFuture<'static, Response<LinkBody>> {
        let address = self.address.get();
        Box::pin(forward::screen(address, request))
    }

    fn runner(&self, channel: RunnerChannel) {
        *self.runner.lock().unwrap_or_else(PoisonError::into_inner) = Some(channel);
    }
}
