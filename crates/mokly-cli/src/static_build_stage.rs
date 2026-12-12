//! Protected transaction staging for the static build view pass.

use std::path::Path;
use std::sync::Arc;

use mokly_graph::types::RenderGeneration;
use mokly_static::error;
use mokly_static::stage_writer::StageWriter;
use mokly_static::transaction::{self, Transaction};

use crate::build::{BuildError, PassStage};
use crate::cancellation::Cancellation;

/// Transaction staging that protects source files before render workers start.
pub(crate) struct ProtectedStage<'a> {
    pub(crate) transaction: &'a mut dyn Transaction,
    pub(crate) root: &'a Path,
    pub(crate) cancellation: Arc<dyn Cancellation>,
}

impl ProtectedStage<'_> {
    pub(crate) fn protect(&mut self, head: &dyn RenderGeneration) -> Result<(), BuildError> {
        let sources = head
            .catalogue()
            .model
            .sources
            .iter()
            .map(|path| self.root.join(path))
            .collect();
        static_result(self.transaction.protect(sources))
    }

    pub(crate) fn writer(&mut self) -> Result<StageWriter, BuildError> {
        static_result(
            self.transaction
                .open_stage(Arc::new(StaticCancellation(self.cancellation.clone()))),
        )
    }
}

impl PassStage for ProtectedStage<'_> {
    fn open(&mut self, head: &dyn RenderGeneration) -> Result<StageWriter, BuildError> {
        self.protect(head)?;
        self.writer()
    }
}

/// Static transaction adapter shares the command's delivered signal state.
pub(crate) struct StaticCancellation(pub(crate) Arc<dyn Cancellation>);

impl transaction::Cancellation for StaticCancellation {
    fn requested(&self) -> bool {
        self.0.drain();
        self.0.requested()
    }
}

/// Wrap a static output failure in `BuildError::Static`.
pub(crate) fn static_result<T>(result: error::Result<T>) -> Result<T, BuildError> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(BuildError::Static { source }),
    }
}
