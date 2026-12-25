//! Find the lookups of the stylesheet import that failed a Serve preparation.

use std::error::Error;

use mokly_cli::build::BuildError;
use mokly_css::error::CssError;
use mokly_css::import_lookups::ImportLookups;
use mokly_graph::error::GraphError;

/// The lookups of the first failed import, or none when another problem failed the build.
pub(crate) fn of(error: &BuildError) -> Option<&ImportLookups> {
    find(error)
}

/// Each adapter keeps the typed failure of the layer below as its source.
fn find<'e>(error: &'e (dyn Error + 'static)) -> Option<&'e ImportLookups> {
    if let Some(error) = error.downcast_ref::<CssError>() {
        return error.lookups();
    }
    if let Some(error) = error.downcast_ref::<Box<GraphError>>() {
        return find(error.as_ref());
    }
    if let Some(GraphError::Attempt { failures, .. }) = error.downcast_ref() {
        return failures.iter().find_map(|failure| find(failure));
    }
    find(error.source()?)
}

#[cfg(test)]
#[path = "_tests_/import_lookups_tests.rs"]
mod import_lookups_tests;
