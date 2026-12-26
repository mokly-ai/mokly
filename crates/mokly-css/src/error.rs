//! Typed stylesheet failures and normative authored diagnostics.
//!
//! The text of each error is [`CssError::text`]: the crate tag and Mokly's
//! words as fixed parts, and the values as input parts. `Display` writes the
//! same text, so each sentence has one copy.

use std::fmt;
use std::result;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::RuntimeDiagnostic;
use thiserror::Error;

use crate::import_lookups::ImportLookups;

/// CSS operation result.
pub type Result<T> = result::Result<T, CssError>;

/// The crate tag of each authoring failure of a stylesheet.
const BUILD_INVALID: Fixed = fixed!("[mokly-css/build-invalid] ");

/// Failures distinguish policy, transform, import, and asset errors.
#[derive(Debug, Error)]
pub enum CssError {
    /// Expected consumer runtime failure with its terminal category intact.
    Runtime {
        /// Typed consumer diagnostic, without internal display wrappers.
        source: RuntimeDiagnostic,
    },
    /// An injected consumer processor failed.
    Internal(#[from] InternalError),
    /// The delivery root cannot form a portable route.
    RootRoute {
        /// Repository-relative root path.
        path: String,
    },
    /// A local import could not resolve under the source-tree policy.
    Import {
        /// Importing source.
        stylesheet: String,
        /// Authored import specifier.
        specifier: String,
        /// The paths whose change can repair the import, when a watch asked for them.
        lookups: Option<Box<ImportLookups>>,
    },
    /// A package import lacks a target in a subfolder and can use a source layout.
    WorkspaceImport {
        /// Importing source.
        stylesheet: String,
        /// Authored import specifier.
        specifier: String,
        /// Name of the package that holds the target.
        package: String,
        /// The paths whose change can repair the import, when a watch asked for them.
        lookups: Option<Box<ImportLookups>>,
    },
    /// An asset violates a normative delivery rule.
    Asset {
        /// Typed rule.
        kind: AssetFailure,
        /// Complete protocol diagnostic: Mokly's words as fixed parts, and
        /// each value, such as a stylesheet, a URL, or a path, as input.
        message: MessageText,
    },
    /// CSS could not be parsed, scoped, or printed.
    Transform {
        /// Typed transform failure.
        kind: TransformFailure,
        /// Complete protocol diagnostic: Mokly's words as fixed parts, and
        /// each value, such as a path, a line and column, an authored name,
        /// or the text of the CSS parser, as input.
        message: MessageText,
    },
    /// A consumer PostCSS implementation must be supplied.
    PostcssUnavailable {
        /// Configured consumer module.
        module: String,
    },
}

/// Asset rejection categories, independent of message text.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum AssetFailure {
    /// Root-absolute URL.
    Absolute,
    /// Missing, escaping, symbolic-link, or non-file target.
    File,
    /// Unsupported asset extension.
    Extension,
    /// Non-portable route.
    Route,
    /// Quoted local image-set string.
    ImageSet,
}

/// Stylesheet rejection categories.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum TransformFailure {
    /// Parse or printer failure.
    Syntax,
    /// Local import after a style rule.
    LateImport,
    /// Unsupported CSS Modules construct.
    Modules,
    /// Generated local name collision.
    Collision,
}

/// Infrastructure errors retain their original source.
#[derive(Debug, Error)]
pub enum InternalError {
    /// Consumer runtime failure.
    Provider {
        /// Typed underlying failure.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
}

impl CssError {
    /// Whether an import of a local stylesheet found no file.
    pub fn unresolved_import(&self) -> bool {
        matches!(self, Self::Import { .. } | Self::WorkspaceImport { .. })
    }

    /// The paths whose change can repair the failed import.
    pub fn lookups(&self) -> Option<&ImportLookups> {
        match self {
            Self::Import { lookups, .. } | Self::WorkspaceImport { lookups, .. } => {
                lookups.as_deref()
            }
            _ => None,
        }
    }

    /// Keep the paths whose change can repair the import. Another failure keeps none.
    pub fn with_lookups(mut self, found: ImportLookups) -> Self {
        if let Self::Import { lookups, .. } | Self::WorkspaceImport { lookups, .. } = &mut self {
            *lookups = Some(Box::new(found));
        }
        self
    }

    /// The text of the error, as `Display` writes it: the crate tag and
    /// Mokly's words are fixed, and each path, stylesheet, specifier,
    /// package, and module is input. The message of an asset or a transform
    /// failure, a runtime diagnostic, and an internal failure keep their own
    /// parts.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Runtime { source } => {
                MessageText::from(fixed!("[mokly-css/runtime] ")).append(source.text())
            }
            Self::Internal(source) => {
                MessageText::from(fixed!("[mokly-css/internal] ")).append(source.text())
            }
            Self::RootRoute { path } => MessageText::from(BUILD_INVALID)
                .fixed(fixed!("cannot deliver imported CSS for "))
                .input(path)
                .fixed(fixed!(
                    ": the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)"
                )),
            Self::Import {
                stylesheet,
                specifier,
                ..
            } => unresolved_import(stylesheet, specifier)
                .fixed(fixed!("; use an existing stylesheet inside repoRoot")),
            Self::WorkspaceImport {
                stylesheet,
                specifier,
                package,
                ..
            } => unresolved_import(stylesheet, specifier)
                .fixed(fixed!("; set moduleResolution.sourcePackages for "))
                .input(package),
            Self::Asset { message, .. } | Self::Transform { message, .. } => {
                MessageText::from(BUILD_INVALID).append(message.clone())
            }
            Self::PostcssUnavailable { module } => MessageText::from(BUILD_INVALID)
                .fixed(fixed!("consumer PostCSS requires a sidecar: "))
                .input(module),
        }
    }
}

/// Writes [`CssError::text`].
impl fmt::Display for CssError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words are
    /// fixed, and the text of the processor failure is input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Provider { source } => {
                MessageText::from(fixed!("consumer processor failed: ")).input(source)
            }
        }
    }
}

/// Writes [`InternalError::text`].
impl fmt::Display for InternalError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

/// The tag and the start of both import failures: the importing stylesheet
/// and the specifier, as input.
fn unresolved_import(stylesheet: &str, specifier: &str) -> MessageText {
    MessageText::from(BUILD_INVALID)
        .fixed(fixed!("could not resolve CSS @import in "))
        .input(stylesheet)
        .fixed(fixed!(": "))
        .input(specifier)
}
