//! A process never evaluates two source roots under one working directory.

use std::path::{Path, PathBuf};

use crate::error::Result;
use crate::methods::Call;
use crate::pool::Pool;
use crate::pool_requests::generation;
use crate::pool_retirement::Signal;
use crate::pool_state::Slot;
use crate::pool_timing::Reason;

impl Pool {
    pub(super) fn source_root(&self, call: &Call) -> Option<PathBuf> {
        let state = self.lock();
        let source = match call {
            Call::Bundle(request) => Some(request.params.source_root.clone()),
            Call::ReadStorybook(params) => Some(params.source_root.clone()),
            Call::RestoreGeneration(params) => Some(params.params.source_root.clone()),
            Call::ProcessCss(params) => Some(params.source_root.clone()),
            Call::TransformViteCss(params) => Some(params.setup.source_root.clone()),
            Call::PrepareContext(params) => Some(params.source_root.clone()),
            Call::BundleLive(_)
            | Call::Describe(_)
            | Call::Bindings(_)
            | Call::RenderScreen(_)
            | Call::RenderComponent(_)
            | Call::RenderStory(_)
            | Call::RenderPage(_)
            | Call::CssModules(_) => {
                generation(call).map(|id| state.bundles[id].source_root.clone())
            }
            Call::Hello(_) | Call::Dispose(_) | Call::DisposeContext(_) | Call::Shutdown(_) => None,
        };
        source.map(PathBuf::from)
    }

    pub(super) fn isolate(
        &self,
        index: usize,
        slot: &mut Option<Slot>,
        root: Option<&Path>,
    ) -> Result<()> {
        let Some(root) = root else {
            return Ok(());
        };
        let Some(current) = slot.take_if(|current| current.source_root != root) else {
            return Ok(());
        };
        let previous_root = current.source_root.clone();
        if let Err(failure) = self.retire(
            index,
            current.into_process(),
            Signal::Kill,
            Reason::RootSwitch,
        ) {
            if !failure.confirmed {
                return Err(failure.error);
            }
            tracing::warn!(error = %failure.error, "sidecar root switch kill failed");
        }
        self.lock()
            .replacement_reasons
            .insert(index, Reason::RootSwitch);
        tracing::debug!(slot = index, previous_root = %previous_root.display(), source_root = %root.display(), "sidecar source root replaced");
        self.forget_other_roots(index, root);
        Ok(())
    }

    pub(super) fn forget_other_roots(&self, index: usize, root: &Path) {
        self.lock()
            .affinity
            .retain(|_, affinity| affinity.index != index || affinity.source_root == root);
        self.ready.notify_all();
    }
}

#[cfg(test)]
#[path = "_tests_/pool_sources_tests.rs"]
mod pool_sources_tests;
