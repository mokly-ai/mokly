//! Lease-loss and publish conflict decisions for one owned run.

use std::sync::atomic::Ordering;

use async_trait::async_trait;
use mkc_build_interface::log::BuildStream;
use mkc_build_interface::runner::{BuildRunControl, PublishConflictAction};
use mkc_store_interface::build::Build;
use mkc_store_interface::build_state::{BuildState, BuildStep};

use super::sink::AttemptSink;

pub(super) fn at_takeover_point(build: &Build) -> bool {
    build.state == BuildState::Running
        && build.step == Some(BuildStep::Publish)
        && build.sandbox_provider_ref.is_some()
}

impl AttemptSink {
    pub(super) fn stop_writes(&self) {
        self.stopped.store(true, Ordering::Release);
    }

    pub(super) fn at_local_takeover_point(&self) -> bool {
        self.publishing.load(Ordering::Acquire) && self.sandbox_recorded.load(Ordering::Acquire)
    }

    pub(super) async fn detach_on_lease_loss(&self) -> bool {
        match self.current().await {
            Ok(current) => current.is_some_and(|build| {
                build.attempt_operation_id == Some(self.operation) && at_takeover_point(&build)
            }),
            Err(_) => self.at_local_takeover_point(),
        }
    }
}

#[async_trait]
impl BuildRunControl for AttemptSink {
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
