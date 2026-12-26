//! Find the lookups of the bundle or the stylesheet compile that failed a Serve preparation.

use std::error::Error;

use mokly_catalogue::error::CatalogueError;
use mokly_cli::build::BuildError;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_render::error::RenderError;

/// The lookups of the first failure that has them, or none when no file can repair the build.
pub(crate) fn of(error: &BuildError) -> Option<&CompileLookups> {
    find(error)
}

/// Each adapter keeps the typed failure of the layer below as its source.
fn find<'e>(error: &'e (dyn Error + 'static)) -> Option<&'e CompileLookups> {
    if let Some(error) = error.downcast_ref::<CssError>() {
        return error.lookups();
    }
    if let Some(RenderError::Repairable { lookups, .. }) = error.downcast_ref() {
        return Some(lookups);
    }
    if let Some(error) = error.downcast_ref::<Box<GraphError>>() {
        return find(error.as_ref());
    }
    if let Some(GraphError::Attempt { failures, .. }) = error.downcast_ref() {
        return failures.iter().find_map(|failure| find(failure));
    }
    if let Some(CatalogueError::Runtime {
        cause: Some(cause), ..
    }) = error.downcast_ref()
    {
        return find(cause.as_ref());
    }
    find(error.source()?)
}

#[cfg(test)]
#[path = "_tests_/compile_lookups_tests.rs"]
mod compile_lookups_tests;
