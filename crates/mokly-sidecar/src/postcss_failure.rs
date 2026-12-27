//! Typed consumer PostCSS failures and their catalogued presentation.

use std::fmt::{self, Display, Formatter};

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use ts_rs::TS;

/// The crate tag of a failure of the consumer's PostCSS processor, with its
/// trailing space. The text of `Error::Postcss` holds it twice: its own tag,
/// then the text of [`PostcssFailure`].
pub(crate) const POSTCSS_TAG: Fixed = fixed!("[mokly-sidecar/postcss] ");

/// Expected PostCSS failure; all source fields are logical repository paths.
#[derive(Clone, Debug, Deserialize, Serialize, TS, Error)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PostcssFailure {
    /// Module evaluation or default export failed.
    Load {
        /// Repository-relative module path without `.` or `..` segments.
        module: String,
        /// Tool detail.
        detail: String,
    },
    /// Unsupported configuration property.
    Key {
        /// Authored property name.
        key: String,
    },
    /// Missing or malformed plugin list.
    Plugins,
    /// Invalid member of a plugin array.
    ArrayPlugin {
        /// Zero-based member index.
        index: u32,
        /// Tool detail.
        detail: String,
    },
    /// Invalid named-plugin options.
    Options {
        /// Authored plugin name.
        plugin: String,
    },
    /// Named plugin resolution or factory failed.
    Factory {
        /// Authored plugin name.
        plugin: String,
        /// Repository-relative module path without `.` or `..` segments.
        module: String,
        /// Tool detail.
        detail: String,
    },
    /// A plugin failed while processing a stylesheet.
    Plugin {
        /// Reporting plugin or unknown.
        plugin: String,
        /// Repository-relative stylesheet.
        stylesheet: String,
        /// Tool detail.
        detail: String,
    },
    /// A plugin emitted an invalid dependency record.
    Dependency {
        /// Reporting plugin or unknown.
        plugin: String,
        /// Repository-relative stylesheet.
        stylesheet: String,
    },
}

impl PostcssFailure {
    /// The text of the failure, as `Display` writes it: the crate tag and
    /// Mokly's words, all fixed. The catalogued sentence of each failure is
    /// its [`PostcssFailure::diagnostic`].
    pub(crate) fn text(&self) -> MessageText {
        MessageText::from(POSTCSS_TAG).fixed(fixed!("consumer processor failed"))
    }

    /// Exact code and text from the imported stylesheet diagnostics catalogue, with
    /// `postcss` as the name of the setting that names the module.
    pub fn diagnostic(&self) -> RuntimeDiagnostic {
        self.diagnostic_for(&MessageText::from(fixed!("postcss")))
    }

    /// Exact code and text from the imported stylesheet diagnostics catalogue. The
    /// messages of a module that fails to load name `setting`, the setting that names
    /// the module, such as `parts[1].postcss` in the parts shape. Mokly's words are
    /// fixed, the setting keeps its own parts, and each value from the sidecar reply,
    /// such as a module, a plugin, an index, or the detail of the consumer's tools,
    /// is input.
    pub fn diagnostic_for(&self, setting: &MessageText) -> RuntimeDiagnostic {
        let code = if matches!(self, Self::Plugin { .. } | Self::Dependency { .. }) {
            RuntimeCode::Build
        } else {
            RuntimeCode::Configuration
        };
        let message = match self {
            Self::Load { module, detail } => MessageText::from(fixed!("could not load "))
                .append(setting.clone())
                .fixed(fixed!(" module "))
                .input(module)
                .fixed(fixed!(": "))
                .input_lines(detail)
                .fixed(fixed!("; default-export an object with plugins")),
            Self::Key { key } => setting
                .clone()
                .fixed(fixed!(" configuration has unsupported key: "))
                .input(key)
                .fixed(fixed!("; only plugins and map are supported")),
            Self::Plugins => setting.clone().fixed(fixed!(
                " plugins must be an array of plugin instances or an object mapping package names to option objects"
            )),
            Self::ArrayPlugin { index, detail } => setting
                .clone()
                .fixed(fixed!(" plugins["))
                .input(index)
                .fixed(fixed!("] is not a PostCSS 8 plugin: "))
                .input_lines(detail)
                .fixed(fixed!(
                    "; use a plugin instance, creator, function or object with a postcss factory"
                )),
            Self::Options { plugin } => setting
                .clone()
                .fixed(fixed!(" plugins["))
                .input(plugin)
                .fixed(fixed!("] must be a plain option object")),
            Self::Factory {
                plugin,
                module,
                detail,
            } => MessageText::from(fixed!("could not load PostCSS plugin "))
                .input(plugin)
                .fixed(fixed!(" from "))
                .input(module)
                .fixed(fixed!(": "))
                .input_lines(detail)
                .fixed(fixed!(
                    "; install and configure it in the consumer repository"
                )),
            Self::Plugin {
                plugin,
                stylesheet,
                detail,
            } => MessageText::from(fixed!("PostCSS plugin "))
                .input(plugin)
                .fixed(fixed!(" failed for "))
                .input(stylesheet)
                .fixed(fixed!(": "))
                .input_lines(detail)
                .fixed(fixed!("; fix the plugin configuration or stylesheet")),
            Self::Dependency { plugin, stylesheet } => MessageText::from(fixed!("PostCSS plugin "))
                .input(plugin)
                .fixed(fixed!(" reported an invalid dependency for "))
                .input(stylesheet)
                .fixed(fixed!(
                    "; report a file or directory path and optional glob"
                )),
        };
        RuntimeDiagnostic { code, message }
    }
}

/// Writes [`PostcssFailure::text`].
impl Display for PostcssFailure {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
