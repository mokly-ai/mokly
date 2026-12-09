//! Static head and base preparation join before any view runs.

use std::panic::resume_unwind;
use std::path::Path;
use std::sync::{Arc, OnceLock};
use std::thread;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_compare::base_render::{BuildBase, LateHead};
use mokly_compare::error::Result;
use mokly_graph::types::RenderGeneration;

use crate::build::{BuildError, CatalogueBuild};
use crate::build_base_reports::BaseReports;
use crate::build_prepare::PreparedHead;
use crate::cancellation::Cancellation;
use crate::grammar::Build;

/// Static base preparation that accepts a working generation later.
pub trait EarlyBase: Send + Sync {
    /// Reports shared by the base preparation services and their terminal routes.
    fn reports(&self) -> &BaseReports;

    /// Prepare the selected historical graph and collect its warnings.
    fn prepare(
        &self,
        config: &ResolvedConfig,
        base: Option<&str>,
        head: &dyn LateHead,
        warnings: &mut Vec<Warning>,
    ) -> Result<BuildBase>;
}

pub(crate) struct BaseSelection {
    pub(crate) result: Result<BuildBase>,
    pub(crate) warnings: Vec<Warning>,
}

impl CatalogueBuild {
    pub(crate) fn prepare_together(
        &self,
        cwd: &Path,
        options: &Build,
        early: &dyn EarlyBase,
    ) -> std::result::Result<(PreparedHead, BaseSelection), BuildError> {
        let config = self.load_config(cwd, options)?;
        self.checkpoint()?;
        let late = HeadPreparation {
            generation: OnceLock::new(),
            reports: early.reports(),
            cancellation: self.cancellation.as_ref(),
        };
        thread::scope(|scope| {
            let pending = PendingHead(&late);
            late.reports.close();
            let span = tracing::Span::current();
            let working = &config;
            let late = &late;
            let base = scope.spawn(move || {
                span.in_scope(|| {
                    let mut warnings = Vec::new();
                    let result =
                        early.prepare(working, options.common.base.as_deref(), late, &mut warnings);
                    BaseSelection { result, warnings }
                })
            });
            let head = self.prepare_head(config.clone(), options).and_then(|head| {
                self.checkpoint()?;
                Ok(head)
            });
            pending.finish(head.as_ref().ok());
            let base = base.join().unwrap_or_else(|error| resume_unwind(error));
            Ok((head?, base))
        })
    }
}

struct HeadPreparation<'a> {
    generation: OnceLock<Option<Arc<dyn RenderGeneration>>>,
    reports: &'a BaseReports,
    cancellation: &'a dyn Cancellation,
}

impl LateHead for HeadPreparation<'_> {
    fn wait(&self) -> Option<Arc<dyn RenderGeneration>> {
        self.generation
            .wait()
            .as_ref()
            .filter(|_| !self.cancellation.requested())
            .cloned()
    }

    fn hold(&self) {
        self.reports.hold();
    }

    fn settle(&self, keep: bool) {
        self.reports.settle(keep);
    }
}

struct PendingHead<'a>(&'a HeadPreparation<'a>);

impl PendingHead<'_> {
    fn finish(self, head: Option<&PreparedHead>) {
        if let Some(head) = head {
            self.0.reports.open();
            let _ = self.0.generation.set(Some(head.generation.clone()));
        }
    }
}

impl Drop for PendingHead<'_> {
    fn drop(&mut self) {
        if self.0.generation.get().is_none() {
            self.0.reports.drop_all();
            let _ = self.0.generation.set(None);
        }
    }
}
