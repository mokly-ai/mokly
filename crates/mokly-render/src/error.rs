//! Typed adapter failures preserve their subsystem sources.

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::error::CssError;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::error::Error;
use mokly_source_interface::error::SourceError;
use thiserror::Error;

/// Integration operation result.
pub type Result<T> = std::result::Result<T, RenderError>;

/// Failures which invalidate a candidate without a fallback render.
#[derive(Debug, Error)]
pub enum RenderError {
    /// A consumer plugin bypassed a nested renderer exclusion.
    #[error(
        "[mokly-render/build-invalid] PostCSS plugin {plugin} reached renderer-owned CSS in {stylesheet}: {excluded} via {intermediate}; import it only from the renderer, import it directly so Mokly can prune it, or use Tailwind @reference"
    )]
    NestedImport {
        /// Reporting plugin.
        plugin: String,
        /// Processed root.
        stylesheet: String,
        /// Renderer-owned file that the plugin reached.
        excluded: String,
        /// Kept intermediate file with the excluded import.
        intermediate: String,
    },
    /// Invalid declared stylesheet path or suffix.
    #[error(
        "[mokly-render/build-invalid] component {component} declares invalid stylesheet {path}"
    )]
    StylesheetPath {
        /// Registered component parent.
        component: String,
        /// Authored declaration.
        path: String,
    },
    /// A declaration names a private or non-public file.
    #[error("[mokly-render/build-invalid] component {component} stylesheet {path}: {source}")]
    StylesheetPolicy {
        /// Registered component parent.
        component: String,
        /// Authored declaration.
        path: String,
        /// Public-file policy cause.
        source: mokly_graph::public_denial::PublicDenial,
    },
    /// Graph policy setup failed before rendering.
    #[error("[mokly-render] {source}")]
    Graph {
        /// Original graph error.
        source: Box<mokly_graph::error::GraphError>,
    },
    /// Sidecar launch, protocol, timeout, or consumer execution failure.
    #[error("[mokly-render] {source}")]
    Sidecar {
        /// Original fail-closed error.
        source: Error,
    },
    /// A renderer whose stylesheet copy a document links did not compile in its graph.
    #[error("[mokly-render/bundle-failed] {message}")]
    Renderer {
        /// The compile diagnostic of the renderer in that graph.
        message: String,
    },
    /// A stylesheet could not be prepared before JavaScript evaluation.
    #[error("[mokly-render] {source}")]
    Css {
        /// Original stylesheet error.
        source: CssError,
    },
    /// Invalid PostCSS dependency report.
    #[error(
        "[mokly-render/build-invalid] {}",
        .reason.message(.plugin, .stylesheet, .path).joined()
    )]
    Dependency {
        /// Stylesheet whose transform reported the dependency.
        stylesheet: String,
        /// Plugin that reported the input.
        plugin: String,
        /// Repository-relative input.
        path: String,
        /// Stable dependency rule.
        reason: DependencyFailure,
    },
    /// Render drafts disagree on a repeated logical input.
    #[error("[mokly-render/build-invalid] conflicting fragment input {key}")]
    Input {
        /// Instance or receiving-slot key.
        key: String,
    },
    /// Another failure, with the files whose change can repair it. Only a Serve head, which
    /// watches these files, gives this variant.
    #[error("{source}")]
    Repairable {
        /// The original failure, never another `Repairable`.
        source: Box<RenderError>,
        /// The files that the bundle read or looked for.
        lookups: Box<CompileLookups>,
    },
    /// An unhandled data or source error.
    #[error("[mokly-render/internal] {0}")]
    Internal(#[from] InternalError),
}

/// Dependency inventory failures, independent of diagnostic strings.
#[derive(Debug, Error)]
pub enum DependencyFailure {
    /// An exact dependency is absent or is not a confined file.
    #[error("PostCSS dependency must be a regular file inside repoRoot")]
    File,
    /// A directory dependency is absent or has the wrong type.
    #[error("PostCSS directory dependency must be a directory inside repoRoot")]
    Directory,
    /// Invalid directory glob.
    #[error("invalid PostCSS directory dependency glob")]
    Glob,
}

/// Infrastructure errors retain their original type.
#[derive(Debug, Error)]
pub enum InternalError {
    /// A request cannot be encoded in a bundle cache key or a PostCSS result key.
    #[error("JSON conversion failed: {source}")]
    Json {
        /// Original JSON failure.
        source: serde_json::Error,
    },
    /// Source access failed.
    #[error("source read failed: {source}")]
    Source {
        /// Original source failure.
        source: SourceError,
    },
}

impl DependencyFailure {
    /// The catalogued sentence of the failure: Mokly's words are fixed, and the
    /// plugin, the stylesheet, and the path are input.
    pub(crate) fn message(&self, plugin: &str, stylesheet: &str, path: &str) -> MessageText {
        let start = MessageText::from(fixed!("PostCSS plugin ")).input(plugin);
        match self {
            Self::File => start
                .fixed(fixed!(" reported a missing dependency for "))
                .input(stylesheet)
                .fixed(fixed!(": "))
                .input(path)
                .fixed(fixed!("; make it a regular file or correct the plugin")),
            Self::Directory => start
                .fixed(fixed!(" reported a missing directory dependency for "))
                .input(stylesheet)
                .fixed(fixed!(": "))
                .input(path)
                .fixed(fixed!("; create the directory or correct the plugin")),
            Self::Glob => start
                .fixed(fixed!(" reported an invalid dependency for "))
                .input(stylesheet)
                .fixed(fixed!(
                    "; report a file or directory path and optional glob"
                )),
        }
    }
}
