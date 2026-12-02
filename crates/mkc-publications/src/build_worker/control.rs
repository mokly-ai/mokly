//! Lease-loss and publish conflict decisions for one owned run.

use std::sync::atomic::Ordering;

use async_trait::async_trait;
use mkc_build_interface::error;
use mkc_build_interface::log::BuildStream;
use mkc_build_interface::runner::{BuildRunControl, PublishConflictAction};
use mkc_store_interface::build_state::BuildState;

use crate::error::{Error, ErrorResultExt};

use super::sink::{AttemptFailure, AttemptSink, lost};

pub(super) enum LeaseLoss {
    Drop,
    Detach,
    Ended,
}

impl AttemptSink {
    pub(super) fn stop_writes(&self) {
        self.stopped.store(true, Ordering::Release);
    }

    pub(super) fn in_publish(&self) -> bool {
        self.publishing.load(Ordering::Acquire)
    }

    pub(super) fn retained_sandbox(&self) -> Option<&String> {
        if self.retaining_sandbox.load(Ordering::Acquire) {
            self.sandbox.get()
        } else {
            None
        }
    }

    pub(super) fn retain_recorded_sandbox(&self) {
        self.retaining_sandbox
            .store(self.sandbox.get().is_some(), Ordering::Release);
    }

    pub(super) async fn lease_loss(&self) -> LeaseLoss {
        let launched = self.launch_intent.load(Ordering::Acquire);
        match self.current().await {
            Ok(Some(build))
                if build.state == BuildState::Running
                    && build.attempt_operation_id == Some(self.operation) =>
            {
                if launched {
                    LeaseLoss::Detach
                } else {
                    LeaseLoss::Drop
                }
            }
            Ok(_) => LeaseLoss::Ended,
            Err(_) if launched => LeaseLoss::Detach,
            Err(_) => LeaseLoss::Drop,
        }
    }
}

#[async_trait]
impl BuildRunControl for AttemptSink {
    fn retain_sandbox_on_drop(&self) -> bool {
        self.retained_sandbox().is_some()
    }

    async fn publish_launch_intended(&self) -> error::Result<()> {
        self.retaining_sandbox.store(true, Ordering::Release);
        let transactions = self.transactions.clone();
        let runtime = self.runtime.clone();
        let (id, lease) = (self.build, self.lease);
        let result = error::ErrorResultExt::context(
            tokio::task::spawn_blocking(move || {
                transactions.run(false, &mut |queries| {
                    if !queries
                        .record_publish_launch_intent(id, lease, &|| runtime.now())
                        .context("record owned publish launch intent")?
                    {
                        return Err(lost());
                    }
                    Ok::<_, Error>(())
                })
            })
            .await,
            "join publish launch intent",
        )?;
        error::ErrorResultExt::context(result, "persist publish launch intent")?;
        if self.stopped.load(Ordering::Acquire) {
            return Err(error::Error::internal(AttemptFailure::Lost));
        }
        self.launch_intent.store(true, Ordering::Release);
        Ok(())
    }

    async fn detach_requested(&self) {
        self.detach.wait().await;
    }

    async fn publish_offset_conflict(&self, _: BuildStream, _: u64) -> PublishConflictAction {
        let owns_lease = match self.current().await {
            Ok(current) => current.is_some_and(|build| {
                build.state == BuildState::Running
                    && build.attempt_operation_id == Some(self.operation)
                    && build.lease_token == Some(self.lease)
                    && build
                        .lease_expires_at
                        .is_some_and(|expiry| expiry > self.runtime.now())
            }),
            Err(_) => *self.expiry.borrow() > self.runtime.now(),
        };
        if owns_lease {
            PublishConflictAction::ReadOn
        } else {
            self.stop_writes();
            PublishConflictAction::Detach
        }
    }
}

#[cfg(test)]
#[path = "_tests_/control_tests.rs"]
mod tests;
