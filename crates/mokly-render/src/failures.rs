//! Map expected adapter failures into typed cross-crate diagnostic data.
//!
//! Each catalogued sentence gives Mokly's words as fixed parts and each value,
//! such as a plugin, a path, or a key, as input parts. The message of a
//! stylesheet error and the cause of a public-file denial keep their own
//! parts, and the compile diagnostic of a renderer is input.

use std::collections::BTreeMap;

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::error::{CssError, InternalError as CssInternalError};
use mokly_graph::error::{GraphError, InternalError};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_sidecar::error::Error;
use mokly_sidecar::failed_lookups::FailedLookups;

use crate::error::RenderError;

impl RenderError {
    /// The files whose change can repair the failure.
    pub fn lookups(&self) -> Option<&CompileLookups> {
        match self {
            Self::Repairable { lookups, .. } => Some(lookups),
            Self::Css { source } => source.lookups(),
            _ => None,
        }
    }

    /// The files that the sidecar gave with a failed request.
    pub(crate) fn sidecar_lookups(&self) -> Option<&FailedLookups> {
        match self {
            Self::Sidecar {
                source: Error::Remote { lookups, .. },
            } => lookups.as_ref(),
            _ => None,
        }
    }

    /// The files that changed during a failed request of the sidecar, with their last states.
    pub(crate) fn sidecar_changes(&self) -> Option<&BTreeMap<String, Option<String>>> {
        match self {
            Self::Sidecar {
                source: Error::Remote {
                    changed_layouts, ..
                },
            } => Some(changed_layouts),
            _ => None,
        }
    }

    /// The repository files that Node loaded for a failed render of a base.
    pub(crate) fn sidecar_loads(&self) -> Option<&BTreeMap<String, String>> {
        match self {
            Self::Sidecar {
                source: Error::Remote {
                    repository_loads, ..
                },
            } => Some(repository_loads),
            _ => None,
        }
    }

    /// The failure of the transform of a stylesheet.
    pub(crate) fn into_transform(self) -> CssError {
        match self.diagnostic() {
            Some(source) => CssError::Runtime { source },
            None => CssInternalError::Provider {
                source: Box::new(self),
            }
            .into(),
        }
    }

    /// Whether a file change can repair the failure.
    pub(crate) fn repairable(&self) -> bool {
        !self.lost_child() && self.diagnostic().is_some()
    }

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
            Self::Repairable { source, .. } => return source.diagnostic(),
            Self::Sidecar { source } => return source.diagnostic(),
            Self::Renderer { message } => {
                return Some(RuntimeDiagnostic {
                    code: RuntimeCode::Bundle,
                    message: MessageText::new().input_lines(message),
                });
            }
            Self::Css { source } => return source.diagnostic(),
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

    /// The failure as the graph reports it. A stylesheet failure keeps its type, so Serve
    /// can read the files that repair it.
    pub(crate) fn into_graph(self) -> GraphError {
        let diagnostic = self.diagnostic();
        match (self, diagnostic) {
            (
                Self::Css {
                    source: CssError::Runtime { source },
                },
                _,
            ) => GraphError::Runtime { source },
            (Self::Css { source }, Some(_)) => GraphError::Css { source },
            (_, Some(source)) => GraphError::Runtime { source },
            (source, None) => GraphError::Internal(InternalError::Provider {
                source: Box::new(source),
            }),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/failures_tests.rs"]
mod failures_tests;
