//! Rendering services and phase reporting for build and publish.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_cli::build_base_reports::BaseReports;
use mokly_cli::cancellation::Cancellation;
use mokly_cli::grammar::Common;
use mokly_cli::output::Style;
use mokly_cli::redaction::{Message, Redactor};
use mokly_cli::static_build::Phases;
use mokly_graph::cache::RenderCache;
use mokly_graph::error::Result;
use mokly_sidecar::workers::Diagnostics;
use mokly_source_interface::tree::SourceTree;

use crate::bundle_runtime::Reporting;
use crate::changes_runtime;
use crate::diagnostic_lines::DiagnosticLines;
use crate::render_runtime::{CommandProfile, Services};

/// Output shared by one-shot render diagnostics and cache announcements.
pub(super) struct OneShotOutput {
    /// Command phase and diagnostic reporter.
    pub(super) phases: Arc<dyn Phases>,
    /// Command output style.
    pub(super) style: Style,
    /// Command redaction for cache paths.
    pub(super) redactor: Arc<Redactor>,
    /// Base reports that wait for the head preparation.
    pub(super) base_reports: Arc<BaseReports>,
}

/// Compose the rendering services and reporting for build and publish.
pub(super) fn one_shot_services(
    tree: Arc<dyn SourceTree>,
    cwd: &Path,
    repository: &Path,
    common: &Common,
    cancellation: Arc<dyn Cancellation>,
    cache: Arc<dyn RenderCache>,
    output: OneShotOutput,
) -> Result<Services> {
    let diagnostics = Arc::new(RenderDiagnostics {
        head_root: repository.to_owned(),
        head: PhaseDiagnostics(output.phases.clone()),
        base: Arc::new(PhaseDiagnostics(
            output.base_reports.phases(output.phases.clone()),
        )),
    });
    let phases = Some(output.phases.clone());
    let mode = output.style.mode;
    let reporter = changes_runtime::reporter(output.phases, output.style, output.redactor);
    let reporting = Reporting {
        mode,
        directory: output
            .base_reports
            .bundle_reporter(repository, reporter.clone()),
    };
    let mut services = Services::with_profile(
        tree,
        cwd,
        repository,
        common,
        diagnostics,
        cancellation,
        cache,
        reporting,
        phases,
        CommandProfile::OneShot,
    )?;
    services.reporter = reporter;
    Ok(services)
}

/// The base root uses the same report record as native comparison steps.
struct RenderDiagnostics {
    head_root: PathBuf,
    head: PhaseDiagnostics,
    base: Arc<PhaseDiagnostics>,
}

impl Diagnostics for RenderDiagnostics {
    fn for_source_root(&self, root: &Path) -> Option<Arc<dyn Diagnostics>> {
        if root == self.head_root {
            return None;
        }
        Some(self.base.clone())
    }

    fn emit(&self, message: &str) {
        self.head.emit(message);
    }
}

impl DiagnosticLines for RenderDiagnostics {
    fn lines_for_source_root(&self, root: &Path) -> Option<Arc<dyn DiagnosticLines>> {
        if root == self.head_root {
            return None;
        }
        Some(self.base.clone())
    }

    fn line(&self, message: &Message) {
        self.head.line(message);
    }
}

struct PhaseDiagnostics(Arc<dyn Phases>);

impl Diagnostics for PhaseDiagnostics {
    fn emit(&self, message: &str) {
        self.line(&Message::new().input(message));
    }
}

impl DiagnosticLines for PhaseDiagnostics {
    fn line(&self, message: &Message) {
        self.0.diagnostic(message);
    }
}
