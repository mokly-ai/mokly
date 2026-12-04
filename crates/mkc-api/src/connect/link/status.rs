//! Stream machine status changes into the link record in order.

use futures_util::StreamExt;
use mkc_store_interface::connect_link::{ServeSource, ServeState};
use mkc_store_interface::error::Result;
use mokly_link::host::{ChannelError, HostLink, StatusLines};
use mokly_link::wire::{Branch, status};
use tokio::time;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::State;
use super::channels::Backoff;

#[derive(Default)]
struct WrittenStatus {
    serve: Option<status::ServeState>,
    branch: Option<Option<Branch>>,
}

impl State {
    pub(super) async fn run_status(
        &self,
        link_id: Uuid,
        link: &dyn HostLink,
        ended: CancellationToken,
    ) {
        let mut backoff = Backoff::new(self.timings);
        let mut written = WrittenStatus::default();
        loop {
            let result = tokio::select! {
                biased;
                result = link.open_status() => result,
                () = ended.cancelled() => return,
            };
            match result {
                Ok(lines) => {
                    backoff.reset();
                    if self.read_status(link_id, lines, &mut written).await {
                        return;
                    }
                }
                Err(ChannelError::Closed) => return,
                Err(error) => tracing::debug!(%link_id, %error, "open connect status channel"),
            }
            tokio::select! {
                () = ended.cancelled() => return,
                () = time::sleep(backoff.next_delay()) => {}
            }
        }
    }

    async fn read_status(
        &self,
        link_id: Uuid,
        mut lines: StatusLines,
        written: &mut WrittenStatus,
    ) -> bool {
        while let Some(line) = lines.next().await {
            let goodbye = line == status::StatusLine::Goodbye;
            if let Err(error) = self.write_status(link_id, line, written).await {
                tracing::warn!(%link_id, ?error, "write connect link status");
            }
            if goodbye {
                return true;
            }
        }
        false
    }

    async fn write_status(
        &self,
        link_id: Uuid,
        line: status::StatusLine,
        written: &mut WrittenStatus,
    ) -> Result<()> {
        match line {
            status::StatusLine::Serve(state) if written.serve.as_ref() != Some(&state) => {
                let stored = serve_state(link_id, &state);
                self.query("record serve state", move |records| {
                    records.record_serve(link_id, &stored)
                })
                .await?;
                written.serve = Some(state);
            }
            status::StatusLine::Branch(branch) if written.branch.as_ref() != Some(&branch) => {
                let stored = branch.as_ref().map(|branch| branch.as_str().to_owned());
                self.query("record checkout branch", move |records| {
                    records.record_branch(link_id, stored.as_deref())
                })
                .await?;
                written.branch = Some(branch);
            }
            status::StatusLine::Goodbye => {
                let now = self.runtime.now();
                self.query("record goodbye", move |records| {
                    records.record_goodbye(link_id, now)
                })
                .await?;
            }
            _ => {}
        }
        Ok(())
    }
}

fn serve_state(link_id: Uuid, state: &status::ServeState) -> ServeState {
    match state {
        status::ServeState::Starting => ServeState::Starting,
        status::ServeState::Ready { source, version } => ServeState::Ready {
            source: match source {
                status::ServeSource::Checkout => ServeSource::Checkout,
                status::ServeSource::Bundled => ServeSource::Bundled,
            },
            version: version.as_str().to_owned(),
        },
        status::ServeState::Stopped { retry_in_seconds } => {
            let max = i32::MAX as u64;
            if *retry_in_seconds > max {
                tracing::warn!(%link_id, retry_in_seconds, "clamp connect serve retry seconds");
            }
            ServeState::Stopped {
                retry_in_seconds: (*retry_in_seconds).min(max) as u32,
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod tests;
