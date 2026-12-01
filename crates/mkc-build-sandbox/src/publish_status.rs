//! Publish exit and heartbeat reads shared across output retries.

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use tokio::time::{Instant, Interval, MissedTickBehavior, interval_at, timeout_at};

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, Supervisor};

pub(crate) const POLL_INTERVAL: Duration = Duration::from_secs(1);
pub(crate) const PROGRESS_TIMEOUT: Duration = Duration::from_secs(60);

type ExitStatus = Result<Option<i32>, Failure>;

pub(crate) struct PublishStatus<'a> {
    pending: Pin<Box<dyn Future<Output = ExitStatus> + Send + 'a>>,
    cached: Option<ExitStatus>,
    read_expiry: Option<Instant>,
}

impl PublishStatus<'_> {
    pub(crate) async fn wait(&mut self) -> ExitStatus {
        if let Some(status) = self.cached {
            return status;
        }
        let status = self.pending.as_mut().await;
        match status {
            Ok(code) => self.record_exit(code),
            Err(_) => self.cached = Some(status),
        }
        status
    }

    pub(crate) fn record_exit(&mut self, code: Option<i32>) {
        self.cached = Some(Ok(code));
        self.read_expiry = Some(Instant::now() + PROGRESS_TIMEOUT);
    }

    pub(crate) fn exit(&self) -> Option<Option<i32>> {
        self.cached.and_then(Result::ok)
    }

    pub(crate) fn expiry(&self, cutoff: Instant) -> Instant {
        self.read_expiry.unwrap_or(cutoff)
    }

    pub(crate) fn read_progress(&mut self) {
        if let Some(expiry) = &mut self.read_expiry {
            *expiry = Instant::now() + PROGRESS_TIMEOUT;
        }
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
            read_expiry: None,
        }
    }

    async fn read_exit(&self) -> Option<i32> {
        let mut tick = poll_interval(Instant::now());
        loop {
            tick.tick().await;
            if let Some(code) = self.exit_record().await {
                return code;
            }
        }
    }

    pub(crate) async fn exit_record(&self) -> Option<Option<i32>> {
        let value = self.record(EXIT_FILE).await?;
        if value == "unknown" {
            Some(None)
        } else {
            value.parse().ok().map(Some)
        }
    }

    async fn stale_heartbeat(&self, resuming: bool) {
        let start = Instant::now();
        let mut tick = poll_interval(start);
        let mut expires = start + PROGRESS_TIMEOUT;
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
                expires = Instant::now() + PROGRESS_TIMEOUT;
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
