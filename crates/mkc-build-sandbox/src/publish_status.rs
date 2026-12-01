//! Publish exit and heartbeat reads shared across output retries.

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use tokio::time::{Instant, Interval, MissedTickBehavior, interval_at, timeout_at};

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, Supervisor};

pub(crate) const POLL_INTERVAL: Duration = Duration::from_secs(1);
const HEARTBEAT_TIMEOUT: Duration = Duration::from_secs(60);

type ExitStatus = Result<Option<i32>, Failure>;

pub(crate) struct PublishStatus<'a> {
    pending: Pin<Box<dyn Future<Output = ExitStatus> + Send + 'a>>,
    cached: Option<ExitStatus>,
}

impl PublishStatus<'_> {
    pub(crate) async fn wait(&mut self) -> ExitStatus {
        if let Some(status) = self.cached {
            return status;
        }
        let status = self.pending.as_mut().await;
        self.cached = Some(status);
        status
    }
}

impl Supervisor<'_> {
    pub(crate) fn status(&self, resuming: bool) -> PublishStatus<'_> {
        PublishStatus {
            pending: Box::pin(async move {
                tokio::select! {
                    biased;
                    exit = self.read_exit() => Ok(exit),
                    () = self.stale_heartbeat(resuming) => Err(Failure::SupervisorHeartbeat),
                }
            }),
            cached: None,
        }
    }

    async fn read_exit(&self) -> Option<i32> {
        let mut tick = poll_interval(Instant::now());
        loop {
            tick.tick().await;
            if let Some(value) = self.record(EXIT_FILE).await {
                if value == "unknown" {
                    return None;
                }
                if let Ok(code) = value.parse() {
                    return Some(code);
                }
            }
        }
    }

    async fn stale_heartbeat(&self, resuming: bool) {
        let start = Instant::now();
        let mut tick = poll_interval(start);
        let mut expires = start + HEARTBEAT_TIMEOUT;
        let mut latest = None;
        while let Ok(newer) = timeout_at(expires, async {
            loop {
                tick.tick().await;
                if let Some(value) = self.record(HEARTBEAT_FILE).await
                    && let Ok(counter) = value.parse::<u64>()
                    && counter > latest.unwrap_or(0)
                {
                    return counter;
                }
            }
        })
        .await
        {
            if !resuming || latest.is_some() {
                expires = Instant::now() + HEARTBEAT_TIMEOUT;
            }
            latest = Some(newer);
        }
    }
}

pub(crate) fn poll_interval(start: Instant) -> Interval {
    let mut tick = interval_at(start, POLL_INTERVAL);
    tick.set_missed_tick_behavior(MissedTickBehavior::Skip);
    tick
}
