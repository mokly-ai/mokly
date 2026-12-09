//! Rendering services and phase reporting for build and publish.

use std::path::Path;
use std::sync::Arc;

use mokly_cli::cancellation::Cancellation;
use mokly_cli::grammar::Common;
use mokly_cli::output::Style;
use mokly_cli::redaction::{Message, Redactor};
use mokly_cli::static_build::Phases;
use mokly_graph::cache::RenderCache;
use mokly_graph::error::Result;
use mokly_model::message_text::MessageText;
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
    let diagnostics = Arc::new(RenderDiagnostics(output.phases.clone()));
    let phases = Some(output.phases.clone());
    let reporting = Reporting {
        mode: output.style.mode,
        directory: changes_runtime::reporter(output.phases, output.style, output.redactor),
    };
    Services::with_profile(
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
    )
}

/// One-shot diagnostics through the phase owner. The fixed words of a sidecar
/// diagnostic stay fixed, and the text of the sidecar child process is input.
struct RenderDiagnostics(Arc<dyn Phases>);

impl Diagnostics for RenderDiagnostics {
    fn emit(&self, message: &MessageText) {
        self.0.diagnostic(&Message::new().text(message));
    }
}

impl DiagnosticLines for RenderDiagnostics {
    fn line(&self, message: &Message) {
        self.0.diagnostic(message);
    }
}
