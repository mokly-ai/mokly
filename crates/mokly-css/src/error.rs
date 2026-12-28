//! Typed stylesheet failures and normative authored diagnostics.
//!
//! The text of each error is [`CssError::text`]: the crate tag and Mokly's
//! words as fixed parts, and the values as input parts. `Display` writes the
//! same text, so each sentence has one copy.

use std::fmt;
use std::result;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::{MessagePart, MessageText};
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use thiserror::Error;

use crate::compile_lookups::CompileLookups;

/// CSS operation result.
pub type Result<T> = result::Result<T, CssError>;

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
    },
    /// A package import lacks a target in a subfolder and can use a source layout.
    WorkspaceImport {
        /// Importing source.
        stylesheet: String,
        /// Authored import specifier.
        specifier: String,
        /// Name of the package that holds the target.
        package: String,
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
    /// Another failure, with the files whose change can repair it. Only a compile whose
    /// caller watches its files gives this variant.
    Repairable {
        /// The original failure, never another `Repairable`.
        source: Box<CssError>,
        /// The files that the compile read or looked for.
        lookups: Box<CompileLookups>,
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
    /// The files whose change can repair the failure.
    pub fn lookups(&self) -> Option<&CompileLookups> {
        match self {
            Self::Repairable { lookups, .. } => Some(lookups),
            _ => None,
        }
    }

    /// Whether a file that the compile read or looked for can repair the failure.
    pub fn repairable(&self) -> bool {
        match self {
            Self::Import { .. }
            | Self::WorkspaceImport { .. }
            | Self::Asset { .. }
            | Self::Transform { .. } => true,
            Self::Runtime { source } => source.code == RuntimeCode::Build,
            Self::RootRoute { .. }
            | Self::Internal(_)
            | Self::PostcssUnavailable { .. }
            | Self::Repairable { .. } => false,
        }
    }

    /// The expected failure as typed data, or nothing for a failure without a catalogued text.
    /// The crate tag stays in place as text that does not print, so a reader that hides
    /// secrets matches one that spans it.
    pub fn diagnostic(&self) -> Option<RuntimeDiagnostic> {
        let message = match self {
            Self::Runtime { source } => return Some(source.clone()),
            Self::Repairable { source, .. } => return source.diagnostic(),
            Self::Internal(_) | Self::PostcssUnavailable { .. } => return None,
            Self::RootRoute { .. }
            | Self::Import { .. }
            | Self::WorkspaceImport { .. }
            | Self::Asset { .. }
            | Self::Transform { .. } => self.message(),
        };
        Some(RuntimeDiagnostic {
            code: RuntimeCode::Build,
            message: MessageText::new()
                .left_out(MessagePart::Fixed(self.tag()))
                .append(message),
        })
    }

    /// The text of the error, as `Display` writes it: the crate tag is fixed,
    /// and the parts of [`CssError::message`] follow it.
    pub fn text(&self) -> MessageText {
        MessageText::from(self.tag()).append(self.message())
    }

    fn tag(&self) -> Fixed {
        match self {
            Self::Repairable { source, .. } => source.tag(),
            Self::Runtime { .. } => fixed!("[mokly-css/runtime] "),
            Self::Internal(_) => fixed!("[mokly-css/internal] "),
            Self::RootRoute { .. }
            | Self::Import { .. }
            | Self::WorkspaceImport { .. }
            | Self::Asset { .. }
            | Self::Transform { .. }
            | Self::PostcssUnavailable { .. } => fixed!("[mokly-css/build-invalid] "),
        }
    }

    /// The words of the error without its crate tag. Mokly's words are fixed, and
    /// each path, stylesheet, specifier, package, and module is input. The message of
    /// an asset or a transform failure, a runtime diagnostic, and an internal failure
    /// keep their own parts.
    fn message(&self) -> MessageText {
        match self {
            Self::Repairable { source, .. } => source.message(),
            Self::Runtime { source } => source.text(),
            Self::Internal(source) => source.text(),
            Self::RootRoute { path } => {
                MessageText::from(fixed!("cannot deliver imported CSS for "))
                    .input(path)
                    .fixed(fixed!(
                        ": the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)"
                    ))
            }
            Self::Import {
                stylesheet,
                specifier,
            } => unresolved_import(stylesheet, specifier)
                .fixed(fixed!("; use an existing stylesheet inside repoRoot")),
            Self::WorkspaceImport {
                stylesheet,
                specifier,
                package,
            } => unresolved_import(stylesheet, specifier)
                .fixed(fixed!("; set moduleResolution.sourcePackages for "))
                .input(package),
            Self::Asset { message, .. } | Self::Transform { message, .. } => message.clone(),
            Self::PostcssUnavailable { module } => {
                MessageText::from(fixed!("consumer PostCSS requires a sidecar: ")).input(module)
            }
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
                MessageText::from(fixed!("consumer processor failed: ")).input_lines(source)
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

/// The start of both import failures: the importing stylesheet
/// and the specifier, as input.
fn unresolved_import(stylesheet: &str, specifier: &str) -> MessageText {
    MessageText::from(fixed!("could not resolve CSS @import in "))
        .input(stylesheet)
        .fixed(fixed!(": "))
        .input(specifier)
}

#[cfg(test)]
#[path = "_tests_/error_tests.rs"]
mod error_tests;
