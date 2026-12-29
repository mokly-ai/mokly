//! Find the files that can repair a failed Serve preparation: the lookups of its bundle or
//! stylesheet compile, or the path that its configuration names and that holds nothing.

use std::borrow::Cow;
use std::collections::BTreeSet;
use std::error::Error;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::BuildError;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::error::CssError;
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::error::GraphError;
use mokly_render::error::RenderError;
use mokly_source_interface::read_states::ReadStates;

/// The lookups of the first failure that has them, or none when no file can repair the build.
pub(crate) fn of(error: &BuildError) -> Option<Cow<'_, CompileLookups>> {
    if let BuildError::Catalogue {
        source: CatalogueError::Config(issue),
    } = error
    {
        return issue
            .missing
            .as_deref()
            .map(|path| Cow::Owned(absent(path)));
    }
    find(error).map(Cow::Borrowed)
}

/// The lookups of `error` with those of `bundle`, the good bundle that a later step rejected.
pub(crate) fn with_bundle(
    error: &BuildError,
    bundle: Option<CompileLookups>,
) -> Option<Cow<'_, CompileLookups>> {
    let own = of(error);
    let Some(mut all) = bundle else {
        return own;
    };
    if let Some(own) = own {
        let own = own.into_owned();
        all.inputs.files.extend(own.inputs.files);
        all.inputs.directories.extend(own.inputs.directories);
        all.inputs
            .dependency_roots
            .extend(own.inputs.dependency_roots);
        all.reported.extend(own.reported);
    }
    Some(Cow::Owned(all))
}

/// The lookup of one configured path that found nothing. A new file behind a linked folder gives
/// an event only at its real path, so that path counts too.
fn absent(path: &Path) -> CompileLookups {
    let reads = ReadStates::new(Arc::new(WorkingTree));
    let real = path.ancestors().skip(1).find_map(|folder| {
        let folder_path = dunce::canonicalize(folder).ok()?;
        Some(folder_path.join(path.strip_prefix(folder).ok()?))
    });
    let paths = [Some(path.to_path_buf()), real].into_iter().flatten();
    CompileLookups {
        inputs: WatchInputs {
            files: paths
                .inspect(|path| reads.absent(path))
                .map(|path| path.to_string_lossy().into_owned())
                .collect(),
            ..WatchInputs::default()
        },
        reported: BTreeSet::new(),
        reads: Arc::new(reads),
    }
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
