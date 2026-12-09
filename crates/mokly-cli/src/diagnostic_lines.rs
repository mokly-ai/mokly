//! The diagnostic stream of a command carries sidecar text and Mokly's own
//! warnings.

use std::path::Path;
use std::sync::Arc;

use mokly_cli::redaction::Message;
use mokly_sidecar::workers::Diagnostics;

/// The diagnostic stream of a command. Sidecar text arrives through
/// [`Diagnostics::emit`] and is input. Mokly's own warnings arrive through
/// [`DiagnosticLines::line`] as messages, so their fixed words print
/// unchanged.
#[cfg_attr(test, unimock::unimock(api = DiagnosticLinesMock))]
pub trait DiagnosticLines: Diagnostics {
    /// Print one diagnostic line built from message parts.
    fn line(&self, message: &Message);

    /// Select the source-owned delivery of `root` for messages, as
    /// [`Diagnostics::for_source_root`] does for sidecar text.
    fn lines_for_source_root(&self, _root: &Path) -> Option<Arc<dyn DiagnosticLines>> {
        None
    }
}
