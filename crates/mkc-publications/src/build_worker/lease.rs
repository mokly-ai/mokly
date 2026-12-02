//! Lease clocks and fenced database operations for a running attempt.

use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::BuildId;
use mkc_store_interface::build::Build;
use tokio::sync::watch;
use tokio::time::timeout;
use uuid::Uuid;

use crate::error::{ErrorResultExt, Result};
use crate::transaction::Transactions;

use super::service::DatabaseBuildWorker;
use super::sink::{AttemptSink, lost};

const RENEW_INTERVAL: Duration = Duration::from_secs(30);
const LEASE_DURATION: TimeDelta = TimeDelta::minutes(2);

impl DatabaseBuildWorker {
    pub(super) async fn wait_for_lease_loss(&self, attempt: &AttemptSink) {
        loop {
            let expiry = *attempt.expiry.borrow();
            let remaining = (expiry - self.runtime.now()).to_std().unwrap_or_default();
            if remaining.is_zero() {
                return;
            }
            let renewal = async {
                self.clock.sleep(RENEW_INTERVAL).await;
                if self.runtime.now() >= expiry {
                    return Ok(None);
                }
                attempt.renew().await
            };
            match timeout(remaining, renewal).await {
                Ok(Ok(Some(expiry))) => {
                    attempt.expiry.send_replace(expiry);
                }
                Ok(Err(_)) => {
                    tracing::warn!(build_id = %attempt.build, "build lease renewal missed");
                }
                Ok(Ok(None)) | Err(_) => return,
            }
        }
    }
}

impl AttemptSink {
    pub(super) async fn current(&self) -> Result<Option<Build>> {
        let transactions = self.transactions.clone();
        let (project, build) = (self.project, self.build);
        tokio::task::spawn_blocking(move || {
            let mut current = None;
            transactions.run(true, &mut |queries| {
                current = queries
                    .build(project, build)
                    .context("read attempt ownership")?;
                Ok(())
            })?;
            Ok(current)
        })
        .await
        .context("join build ownership read")?
    }

    async fn renew(&self) -> Result<Option<DateTime<Utc>>> {
        let transactions = self.transactions.clone();
        let runtime = self.runtime.clone();
        let (build, lease) = (self.build, self.lease);
        tokio::task::spawn_blocking(move || {
            let mut expiry = None;
            transactions.run(false, &mut |queries| {
                let sampled = watch::Sender::new(None);
                let clock = || {
                    let at = runtime.now();
                    sampled.send_replace(Some(at));
                    at
                };
                expiry = if queries
                    .renew_build(build, lease, &clock, LEASE_DURATION)
                    .context("renew build lease")?
                {
                    Some(sampled.borrow().ok_or_else(lost)? + LEASE_DURATION)
                } else {
                    None
                };
                Ok(())
            })?;
            Ok(expiry)
        })
        .await
        .context("join build renewal")?
    }

    pub(super) async fn release(&self) -> Result<()> {
        let transactions = self.transactions.clone();
        let runtime = self.runtime.clone();
        let (build, lease) = (self.build, self.lease);
        tokio::task::spawn_blocking(move || {
            release_lease(transactions.as_ref(), runtime.as_ref(), build, lease)
        })
        .await
        .context("join build lease release")?
    }
}

pub(super) fn release_lease(
    transactions: &dyn Transactions,
    runtime: &dyn Runtime,
    build: BuildId,
    lease: Uuid,
) -> Result<()> {
    transactions.run(false, &mut |queries| {
        queries
            .release_build_lease(build, lease, &|| runtime.now())
            .context("release detached build lease")?;
        Ok(())
    })
}
