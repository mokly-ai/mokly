//! The reads of a retained base stop at cancellation, and the first failure releases the base.

use std::io::Write;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_graph::asset_delivery::AssetRead;
use mokly_graph::error::{GraphError, Result};
use mokly_graph::types::RenderGeneration;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::base_retention::BaseReuse;

pub(crate) struct ReadState {
    pub(crate) reuse: BaseReuse,
    failed: AtomicBool,
}

impl ReadState {
    pub(crate) fn new(reuse: BaseReuse) -> Self {
        Self {
            reuse,
            failed: AtomicBool::new(false),
        }
    }

    pub(crate) fn failed(&self) -> bool {
        self.failed.load(Ordering::Acquire)
    }

    pub(crate) fn check_cancelled(&self) -> Result<()> {
        if self.reuse.cancellation.cancelled() {
            return Err(GraphError::Runtime {
                source: RuntimeDiagnostic {
                    code: RuntimeCode::Cancelled,
                    message: MessageText::from(fixed!("comparison cancelled")),
                },
            });
        }
        self.reuse.base.generation.check_cancelled()
    }

    fn record<T>(&self, result: Result<T>) -> Result<T> {
        if result.is_err()
            && !self.reuse.cancellation.cancelled()
            && !self.failed.swap(true, Ordering::AcqRel)
        {
            self.reuse.releaser.release(&self.reuse.base);
        }
        result
    }

    pub(crate) fn read<T>(
        &self,
        call: impl FnOnce(&dyn RenderGeneration) -> Result<T>,
    ) -> Result<T> {
        self.check_cancelled()?;
        self.record(call(self.reuse.base.generation.as_ref()))
    }
}

pub(crate) struct ReaderAsset {
    inner: Box<dyn AssetRead>,
    state: Arc<ReadState>,
}

impl ReaderAsset {
    pub(crate) fn new(inner: Box<dyn AssetRead>, state: Arc<ReadState>) -> Self {
        Self { inner, state }
    }
}

impl AssetRead for ReaderAsset {
    fn length(&self) -> u64 {
        self.inner.length()
    }
    fn copy_to(&mut self, output: &mut dyn Write) -> Result<()> {
        self.state.check_cancelled()?;
        self.state.record(self.inner.copy_to(output))
    }
}
