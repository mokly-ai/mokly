//! Runner channel lifecycle and backoff shared by the link tasks.

use std::time::Duration;

use mokly_link::host::{ChannelError, HostLink};
use tokio::sync::oneshot;
use tokio::time;

use super::{HeldLink, LinkTimings, RunnerHandler};

pub(super) struct Backoff {
    first: Duration,
    current: Duration,
    max: Duration,
}

impl Backoff {
    pub(super) fn new(timings: LinkTimings) -> Self {
        Self {
            first: timings.retry,
            current: timings.retry,
            max: timings.retry_max,
        }
    }

    pub(super) fn next_delay(&mut self) -> Duration {
        let delay = self.current;
        self.current = self.current.saturating_mul(2).min(self.max);
        delay
    }

    pub(super) fn reset(&mut self) {
        self.current = self.first;
    }
}

pub(super) async fn run_runner(
    link: &dyn HostLink,
    handler: &dyn RunnerHandler,
    held: HeldLink,
    first_open: oneshot::Sender<()>,
    timings: LinkTimings,
) {
    let mut first_open = Some(first_open);
    let mut backoff = Backoff::new(timings);
    loop {
        let result = link.open_runner().await;
        if let Some(signal) = first_open.take() {
            let _ = signal.send(());
        }
        match result {
            Ok(channel) => {
                backoff.reset();
                handler.serve(held.clone(), channel).await;
            }
            Err(ChannelError::Closed) => return,
            Err(error) => {
                tracing::debug!(link_id = %held.link_id, %error, "open connect runner channel")
            }
        }
        time::sleep(backoff.next_delay()).await;
    }
}

#[cfg(test)]
#[path = "_tests_/runner_tests.rs"]
mod tests;
