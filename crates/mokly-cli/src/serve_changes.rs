//! Serve comparison composition shares the head runtime and captured warning attempt.

use std::cell::RefCell;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_cli::cancellation::Cancellation;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::serve::PreparedServe;
use mokly_cli::{build_output, serve_errors, serve_output};
use mokly_compare::base_render::selected_base;
use mokly_compare::comparison_reuse::{ComparisonReuse, ReuseAttempt};
use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::extraction_snapshots::Snapshots;
use mokly_graph::types::RenderGeneration;
use mokly_model::fixed;
use mokly_render::runtime::Runtime;
use mokly_server::changes::{
    CaptureLease, ChangeCancellation, ChangeProgress, ChangeRun, ChangeSource,
};
use mokly_server::changes_background::PendingChanges;
use mokly_server::comparison_graph::FrozenResources;
use mokly_server::error::{Result, ServerError};

use crate::allocator::PurgeDelay;
use crate::diagnostic_lines::DiagnosticLines;
use crate::serve_base::BaseSlot;
use crate::serve_capture_cancel::{CaptureCancellation, CaptureScopes};
use crate::serve_eager::{EagerStarts, PendingBase};
use crate::serve_eager_diagnostics::DiagnosticRouting;
use crate::serve_git::GitWork;
use crate::serve_pool::PoolScheduling;
use crate::serve_progress::{Progress, TerminalEvent};
use crate::serve_reporter::GitRefresh;
use crate::serve_warnings::{AttemptWarnings, WarningScopes};
use crate::terminal::Terminal;

pub(super) trait ChangeSources: Send + Sync {
    fn create(
        &self,
        prepared: &PreparedServe,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Arc<dyn ChangeSource>;
}

#[derive(Clone)]
pub(super) struct ServeChanges {
    /// Allocator policy shared by all Changes sources in this Serve command.
    pub(super) purge_delay: Arc<dyn PurgeDelay + Send + Sync>,
    pub(super) eager: Option<Arc<dyn EagerStarts>>,
    pub(super) diagnostics: Arc<dyn DiagnosticLines>,
    pub(super) routing: Option<Arc<dyn DiagnosticRouting>>,
    pub(super) reuse: Arc<dyn ComparisonReuse>,
    /// All source generations share one optional captured base.
    pub(super) kept_base: Arc<BaseSlot>,
    pub(super) sidecars: Arc<dyn PoolScheduling>,
    pub(super) progress: Arc<dyn Progress>,
    pub(super) refreshes: Arc<dyn GitRefresh>,
    pub(super) cache_announced: Arc<AtomicBool>,
    pub(super) extraction_snapshots: Arc<dyn Snapshots>,
    pub(super) warnings: Arc<dyn WarningScopes>,
    pub(super) runtime: Arc<Runtime>,
    pub(super) git: Arc<dyn GitWork>,
    pub(super) cancellation: Arc<dyn Cancellation>,
    pub(super) terminal: Arc<dyn Terminal>,
    pub(super) style: Style,
    pub(super) redactor: Arc<Redactor>,
    /// The error of the last comparison, when it failed. A rebuild that fails with the
    /// same error does not print it again.
    pub(super) reported: Arc<Mutex<Option<SafeText>>>,
    pub(super) base: Option<String>,
    pub(super) install_scripts: Option<bool>,
}
impl ChangeSources for ServeChanges {
    fn create(
        &self,
        prepared: &PreparedServe,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Arc<dyn ChangeSource> {
        Arc::new(Source {
            preparation: self
                .eager
                .as_ref()
                .and_then(|eager| eager.bind(&prepared.config)),
            services: self.clone(),
            config: prepared.config.clone(),
            head: Arc::new(FrozenResources::new(prepared.generation.clone())),
            warnings,
            pending: Arc::new(Mutex::new(Vec::new())),
            operation: Arc::new(CaptureCancellation::default()),
            references: Mutex::new(None),
            staging: Mutex::new(None),
        })
    }
}
pub(super) struct Source {
    pub(super) preparation: Option<Arc<dyn PendingBase>>,
    pub(super) staging: Mutex<Option<Arc<dyn ReuseAttempt>>>,
    pub(super) references: Mutex<Option<(Vec<String>, String)>>,
    pub(super) operation: Arc<dyn CaptureScopes>,
    pub(super) pending: Arc<Mutex<Vec<Warning>>>,
    pub(super) services: ServeChanges,
    pub(super) config: ResolvedConfig,
    pub(super) head: Arc<dyn RenderGeneration>,
    pub(super) warnings: Arc<dyn AttemptWarnings>,
}
impl ChangeSource for Source {
    fn settled(&self) {
        self.head.prepare_render_reuse();
    }

    fn pending(&self) -> Option<Arc<dyn PendingChanges>> {
        self.preparation.as_ref().and_then(|pending| {
            self.services
                .eager
                .as_ref()
                .and_then(|eager| eager.take(pending))
        })
    }
    fn settle_pending(&self, accepted: bool) {
        if let Some(pending) = &self.preparation {
            pending.settled(accepted);
        }
    }
    fn started(&self, cancel: Arc<dyn ChangeCancellation>) -> Option<Box<dyn ChangeRun>> {
        let phase = RefCell::new(None);
        cancel.commit(&TerminalEvent(&|| {
            self.warnings.event(&|| {
                let label = Message::new()
                    .fixed(fixed!("Comparing with "))
                    .input(selected_base(&self.config, self.services.base.as_deref()));
                *phase.borrow_mut() = Some(self.services.progress.begin(label, cancel.clone()));
            })
        }));
        phase.into_inner()
    }

    fn capture_scope(&self, cancel: Arc<dyn ChangeCancellation>) -> Option<Box<dyn CaptureLease>> {
        Some(self.operation.enter(cancel))
    }

    fn refreshed(&self) -> Option<Arc<dyn ChangeSource>> {
        let warnings = self.services.warnings.current();
        warnings.event(&|| {
            self.services
                .refreshes
                .refreshing(selected_base(&self.config, self.services.base.as_deref()))
        });
        Some(Arc::new(Self {
            preparation: None,
            services: self.services.clone(),
            config: self.config.clone(),
            head: self.head.clone(),
            warnings,
            pending: Arc::new(Mutex::new(Vec::new())),
            operation: Arc::new(CaptureCancellation::default()),
            references: Mutex::new(None),
            staging: Mutex::new(None),
        }))
    }
    fn references(&self, cancel: Arc<dyn ChangeCancellation>) -> Result<String> {
        self.references_native(cancel)
    }
    fn classify(
        &self,
        cancel: Arc<dyn ChangeCancellation>,
        progress: Arc<dyn ChangeProgress>,
        merge_base: &str,
    ) -> Result<ComparisonResult> {
        self.classify_native(cancel, progress, merge_base)
    }
    fn finished(
        &self,
        result: std::result::Result<&ComparisonResult, &ServerError>,
        elapsed: Duration,
    ) {
        if result.is_ok() {
            self.services.purge_delay.return_freed_memory_sooner();
        }
        if let Some(staging) = self
            .staging
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take()
        {
            if result.is_ok() {
                staging.accept();
            } else {
                staging.discard();
            }
        }
        let mut warnings = self
            .pending
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone();
        if let Ok(result) = &result {
            warnings.extend(
                result
                    .warnings
                    .iter()
                    .filter(|warning| {
                        matches!(warning.code, "base-dependencies" | "base-conversion")
                    })
                    .cloned(),
            );
        }
        self.warnings.finish(&warnings, false, &|warnings| {
            self.services.terminal.stderr(&build_output::warnings(
                &self.services.style,
                warnings,
                &self.services.redactor,
            ));
            let mut reported = self
                .services
                .reported
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            match result {
                Ok(result) => {
                    *reported = None;
                    self.services.terminal.stdout(&serve_output::changes_ready(
                        &self.services.style,
                        result.counts.changes,
                        result.counts.moved,
                        result.counts.ignored_only,
                        elapsed,
                    ));
                }
                Err(error) => {
                    let failure =
                        serve_errors::failure(&self.services.style, error, &self.services.redactor);
                    // Rich mode cuts each line at the terminal width, so it can print
                    // two different errors as the same text.
                    let complete = Style {
                        mode: Mode::Plain,
                        ..self.services.style.clone()
                    };
                    let complete = serve_errors::failure(&complete, error, &self.services.redactor);
                    if reported.as_ref() != Some(&complete) {
                        self.services.terminal.stderr(&failure);
                        *reported = Some(complete);
                    }
                    self.services
                        .terminal
                        .stdout(&serve_output::changes_unavailable(
                            &self.services.style,
                            &serve_errors::changes_reason(error, self.services.style.mode),
                            &self.services.redactor,
                        ));
                }
            }
        });
        self.services.sidecars.base_finished();
        if let Some(store) = &self.services.runtime.document_store {
            store.resume();
        }
    }
    fn discarded(&self) {
        if let Some(staging) = self
            .staging
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take()
        {
            staging.discard();
        }
    }
}

#[cfg(test)]
#[path = "_tests_/serve_changes_tests.rs"]
mod serve_changes_tests;

#[cfg(test)]
#[path = "_tests_/serve_repeated_failure_tests.rs"]
mod serve_repeated_failure_tests;

#[cfg(test)]
#[path = "_tests_/serve_reuse_support.rs"]
mod serve_reuse_support;

#[cfg(test)]
#[path = "_tests_/serve_return_tests.rs"]
mod serve_return_tests;
