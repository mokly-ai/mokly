//! Injectable operation for one build attempt.

use std::future::{Future, pending};
use std::pin::Pin;
use std::sync::Arc;

use async_trait::async_trait;

use crate::log::{BuildLogSink, BuildStream};
use crate::outcome::BuildOutcome;
use crate::request::{BuildRequest, BuildResumeRequest};

/// An attempt future that a caller can ask to detach during supervised publish.
pub type DetachableBuild<'a> = Pin<Box<dyn Future<Output = BuildRunResult> + Send + 'a>>;

/// Whether the runner finished the attempt or handed off its sandbox.
#[derive(Debug)]
pub enum BuildRunResult {
    /// The attempt ended with an ordinary runner outcome.
    Finished(BuildOutcome),
    /// Polling and log delivery stopped, and the sandbox stays available.
    Detached,
}

/// Decision after a competing writer advanced the publish stream.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PublishConflictAction {
    /// Read from the store's current offset.
    ReadOn,
    /// Stop polling and leave the sandbox available for takeover.
    Detach,
}

/// Caller control during supervised publish.
#[unimock::unimock(api = BuildRunControlMock)]
#[async_trait]
pub trait BuildRunControl: Send + Sync {
    /// Resolve when the caller wants to detach. Retain requests until the runner
    /// observes them during supervised publish.
    async fn detach_requested(&self) {
        pending().await
    }

    /// Choose what to do after the sink refuses a file range.
    /// The runner pauses delivery while this decision is pending.
    async fn publish_offset_conflict(
        &self,
        _stream: BuildStream,
        _current_offset: u64,
    ) -> PublishConflictAction {
        PublishConflictAction::ReadOn
    }
}

/// Runs one build without persistence, HTTP or scheduling.
#[unimock::unimock(api = BuildRunnerMock)]
pub trait BuildRunner: Send + Sync {
    /// Run to one outcome; dropping the future requests sandbox destruction.
    fn run(
        &self,
        request: BuildRequest,
        sink: Arc<dyn BuildLogSink>,
    ) -> Pin<Box<dyn Future<Output = BuildOutcome> + Send + '_>>;

    /// Run with a caller-controlled detach request and publish conflict decision.
    /// Await `Detached` to confirm the hand-off. Dropping a run requests destruction.
    fn run_detachable(
        &self,
        request: BuildRequest,
        sink: Arc<dyn BuildLogSink>,
        control: Arc<dyn BuildRunControl>,
    ) -> DetachableBuild<'_>;

    /// Continue polling an existing attempt. The future takes ownership when polled.
    /// Without control, read on after conflicts.
    fn resume(
        &self,
        request: BuildResumeRequest,
        sink: Arc<dyn BuildLogSink>,
        control: Option<Arc<dyn BuildRunControl>>,
    ) -> DetachableBuild<'_>;
}
