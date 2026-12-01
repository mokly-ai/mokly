//! Publish terminal and heartbeat reads shared across output retries.

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use tokio::time::{Instant, Interval, MissedTickBehavior, interval_at, timeout_at};

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, RecordRead, Supervisor};

pub(crate) const POLL_INTERVAL: Duration = Duration::from_secs(1);
pub(crate) const PUBLISH_GRACE: Duration = Duration::from_secs(30);
pub(crate) const PROGRESS_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Clone, Copy)]
pub(crate) enum PublishRecord {
    Exit(Option<i32>),
    Timeout,
}

type TerminalStatus = Result<Option<PublishRecord>, Failure>;

pub(crate) struct PublishStatus<'a> {
    pending: Pin<Box<dyn Future<Output = TerminalStatus> + Send + 'a>>,
    cached: Option<TerminalStatus>,
    read_expiry: Instant,
}

impl PublishStatus<'_> {
    pub(crate) async fn wait(&mut self) -> TerminalStatus {
        if let Some(status) = self.cached {
            return status;
        }
        let status = self.pending.as_mut().await;
        self.cached = Some(status);
        if matches!(status, Ok(Some(_))) {
            self.read_progress();
        }
        status
    }

    pub(crate) fn record(&self) -> Option<PublishRecord> {
        self.cached.and_then(|status| status.ok().flatten())
    }

    pub(crate) fn expiry(&self) -> Instant {
        self.read_expiry
    }

    pub(crate) fn read_progress(&mut self) {
        self.read_expiry = Instant::now() + PROGRESS_TIMEOUT;
    }
}

impl Supervisor<'_> {
    pub(crate) fn status(&self, cutoff: Instant, resuming: bool) -> PublishStatus<'_> {
        PublishStatus {
            pending: Box::pin(async move {
                tokio::select! {
                    biased;
                    record = self.wait_for_record(cutoff) => record,
                    () = self.stale_heartbeat(resuming) => Err(Failure::SupervisorHeartbeat),
                }
            }),
            cached: None,
            read_expiry: cutoff,
        }
    }

    async fn wait_for_record(&self, cutoff: Instant) -> TerminalStatus {
        let start = Instant::now();
        let first_limit = if start < cutoff {
            cutoff.min(start + PUBLISH_GRACE)
        } else {
            start + PUBLISH_GRACE
        };
        let mut sample = self.terminal_record(first_limit).await;
        let mut tick = poll_interval(start + POLL_INTERVAL);
        while !matches!(sample, RecordRead::Present(_))
            && Instant::now() < cutoff
            && timeout_at(cutoff, tick.tick()).await.is_ok()
            && Instant::now() < cutoff
        {
            sample = self
                .terminal_record(cutoff.min(Instant::now() + PUBLISH_GRACE))
                .await;
        }
        match sample {
            RecordRead::Present(record) => Ok(Some(record)),
            RecordRead::Missing => Ok(None),
            RecordRead::Failed => Err(Failure::SupervisorRecordRead),
        }
    }

    async fn terminal_record(&self, cutoff: Instant) -> RecordRead<PublishRecord> {
        self.record(EXIT_FILE, cutoff, |value| match value {
            "unknown" => Some(PublishRecord::Exit(None)),
            "timeout" => Some(PublishRecord::Timeout),
            code => code
                .parse()
                .ok()
                .map(|code| PublishRecord::Exit(Some(code))),
        })
        .await
    }

    async fn stale_heartbeat(&self, resuming: bool) {
        let start = Instant::now();
        let mut tick = poll_interval(start);
        let mut expires = start + PROGRESS_TIMEOUT;
        let mut latest = None;
        while let Ok(newer) = timeout_at(expires, async {
            loop {
                tick.tick().await;
                let limit = expires.min(Instant::now() + PUBLISH_GRACE);
                if let RecordRead::Present(counter) = self
                    .record(HEARTBEAT_FILE, limit, |value| value.parse::<u64>().ok())
                    .await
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
