//! The text of each comparison failure: the crate tag and Mokly's words as
//! fixed parts, and each value, such as a path, a commit, a limit, an exit
//! status, or the text of Git, of the system, or of an output sink, as input
//! parts. `Display` writes the same text, so each sentence has one copy.

use std::fmt;
use std::path::Path;

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use super::{Error, InternalError};

/// The tag of a failed base and of a cancelled preparation.
const BASE: Fixed = fixed!("[mokly-compare/base] ");

/// The tag of a full or unsafe base cache.
const CACHE: Fixed = fixed!("[mokly-compare/cache] ");

/// The tag of a rejected dependency input.
const DEPENDENCIES: Fixed = fixed!("[mokly-compare/dependencies] ");

/// The tag of a package manager failure.
const INSTALL: Fixed = fixed!("[mokly-compare/install] ");

impl Error {
    /// The text of the error, as `Display` writes it: the crate tag and
    /// Mokly's words are fixed. Each path, commit, limit, and exit status is
    /// input, a quoted path with its quotes. The text of Git and of an output
    /// sink is input too. A nested comparison, catalogue, graph, or internal
    /// error keeps its own parts.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Limit { path, source } => MessageText::from(fixed!("[mokly-compare/limit] "))
                .input(path)
                .fixed(fixed!(": "))
                .input(source),
            Self::SourceFailure { source } => {
                MessageText::from(fixed!("[mokly-compare/source] ")).append(source.text())
            }
            Self::Base { commit, source, .. } => MessageText::from(BASE)
                .fixed(fixed!("base "))
                .input(commit)
                .fixed(fixed!(": "))
                .append(source.text()),
            Self::Catalogue { source } => {
                MessageText::from(fixed!("[mokly-compare/catalogue] ")).append(source.text())
            }
            Self::Graph { source } => {
                MessageText::from(fixed!("[mokly-compare/render] ")).append(source.text())
            }
            Self::ViewOutput { source } => {
                MessageText::from(fixed!("[mokly-compare/output] ")).input(source)
            }
            Self::CommandUnavailable => {
                MessageText::from(INSTALL).fixed(fixed!("package manager is unavailable"))
            }
            Self::LocalOutside { path } => MessageText::from(DEPENDENCIES)
                .fixed(fixed!("local package is outside the repository: \""))
                .escaped_input(path, Escape::Debug)
                .fixed(fixed!("\"")),
            Self::CommandOutputLimit => {
                MessageText::from(INSTALL).fixed(fixed!("command output exceeds 1 MiB per stream"))
            }
            Self::Git { source } => MessageText::from(fixed!("[mokly-compare/git] ")).input(source),
            Self::Cancelled => MessageText::from(BASE).fixed(fixed!("preparation cancelled")),
            Self::CacheLimit { limit } => MessageText::from(CACHE)
                .fixed(fixed!("cache exceeds its "))
                .input(limit)
                .fixed(fixed!("-byte bound")),
            Self::UnsafeCache { path } => quoted_path(
                MessageText::from(CACHE).fixed(fixed!("unsafe cache path ")),
                path,
            ),
            Self::InstallFailed { status } => MessageText::from(INSTALL)
                .fixed(fixed!("package manager exited with status "))
                .input(format!("{status:?}")),
            Self::InstallTimeout => MessageText::from(INSTALL)
                .fixed(fixed!("dependency install reached its time limit")),
            Self::UnsupportedManager => {
                MessageText::from(INSTALL).fixed(fixed!("unsupported package manager or lockfile"))
            }
            Self::UnsupportedVersion => {
                MessageText::from(INSTALL).fixed(fixed!("package manager version unsupported"))
            }
            Self::YarnPnp => {
                MessageText::from(INSTALL).fixed(fixed!("Yarn Plug'n'Play is unsupported"))
            }
            Self::InvalidInput { path } => MessageText::from(DEPENDENCIES)
                .fixed(fixed!("invalid dependency input \""))
                .escaped_input(path, Escape::Debug)
                .fixed(fixed!("\"")),
            Self::Internal(source) => {
                MessageText::from(fixed!("[mokly-compare/internal] ")).append(source.text())
            }
        }
    }
}

/// Add a path in Rust's `Debug` form, between quotes. The path stays raw for a
/// reader that hides secrets when the `Debug` text of the path is the `Debug`
/// text of its UTF-8 text, as for each valid UTF-8 path on Unix. Each other
/// path keeps its `Debug` text as input, so its bytes stay the same.
fn quoted_path(text: MessageText, path: &Path) -> MessageText {
    let debug = format!("{path:?}");
    match path.to_str() {
        Some(value) if debug == format!("{value:?}") => text
            .fixed(fixed!("\""))
            .escaped_input(value, Escape::Debug)
            .fixed(fixed!("\"")),
        _ => text.input(debug),
    }
}

/// Writes [`Error::text`].
impl fmt::Display for Error {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words are
    /// fixed, and the route and the text of the random source, of
    /// `serde_json`, of the system, and of `mokly-platform` are input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::MissingViewUsage { route } => {
                MessageText::from(fixed!("before view usage is missing for ")).input(route)
            }
            Self::Entropy { source } => {
                MessageText::from(fixed!("publication randomness failed: ")).input(source)
            }
            Self::Json { source } => {
                MessageText::from(fixed!("JSON encoding failed: ")).input(source)
            }
            Self::Io { source } => MessageText::from(fixed!("I/O failed: ")).input(source),
            Self::Platform { source } => {
                MessageText::from(fixed!("platform operation failed: ")).input(source)
            }
            Self::Worker => MessageText::from(fixed!("pipe worker failed")),
        }
    }
}

/// Writes [`InternalError::text`].
impl fmt::Display for InternalError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
