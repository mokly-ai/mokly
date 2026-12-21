//! Map expected adapter failures into typed cross-crate diagnostic data.
//!
//! Each catalogued sentence gives Mokly's words as fixed parts and each value,
//! such as a plugin, a path, or a key, as input parts. The message of a
//! stylesheet error and the cause of a public-file denial keep their own
//! parts, and the compile diagnostic of a renderer is input.

use mokly_css::error::CssError;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_sidecar::error::Error;

use crate::error::RenderError;

impl RenderError {
    /// A request that timed out or whose sidecar exited on both attempts.
    pub(crate) fn lost_child(&self) -> bool {
        matches!(
            self,
            Self::Sidecar {
                source: Error::RequestTimeout { .. } | Error::RequestCrashed { .. },
            }
        )
    }

    pub(crate) fn diagnostic(&self) -> Option<RuntimeDiagnostic> {
        let message = match self {
            Self::Sidecar { source } => return source.diagnostic(),
            Self::Renderer { message } => {
                return Some(RuntimeDiagnostic {
                    code: RuntimeCode::Bundle,
                    message: MessageText::new().input(message),
                });
            }
            Self::Css {
                source: CssError::Runtime { source },
            } => return Some(source.clone()),
            Self::Css {
                source: CssError::Transform { message, .. } | CssError::Asset { message, .. },
            } => message.clone(),
            Self::Input { key } => {
                MessageText::from(fixed!("conflicting fragment input ")).input(key)
            }
            Self::NestedImport {
                plugin,
                stylesheet,
                excluded,
                intermediate,
            } => MessageText::from(fixed!("PostCSS plugin "))
                .input(plugin)
                .fixed(fixed!(" reached renderer-owned CSS in "))
                .input(stylesheet)
                .fixed(fixed!(": "))
                .input(excluded)
                .fixed(fixed!(" via "))
                .input(intermediate)
                .fixed(fixed!(
                    "; import it only from the renderer, import it directly so Mokly can prune it, or use Tailwind @reference"
                )),
            Self::Dependency {
                stylesheet,
                plugin,
                path,
                reason,
            } => reason.message(plugin, stylesheet, path),
            Self::StylesheetPath { component, path } => MessageText::from(fixed!("component "))
                .input(component)
                .fixed(fixed!(" declares invalid stylesheet "))
                .input(path),
            Self::StylesheetPolicy {
                component,
                path,
                source,
            } => MessageText::from(fixed!("component "))
                .input(component)
                .fixed(fixed!(" stylesheet "))
                .input(path)
                .fixed(fixed!(": "))
                .append(source.reason()),
            _ => return None,
        };
        Some(RuntimeDiagnostic {
            code: RuntimeCode::Build,
            message,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/failures_tests.rs"]
mod failures_tests;
