//! Each root gets a recording tree and resolver while PostCSS keeps its attempt state.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::Arc;

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::compiler::Compiler;
use mokly_css::error::{CssError, Result};
use mokly_css::resolution::Resolution;
use mokly_css::resolver::{ImportResolver, SourceResolver};
use mokly_css::types::{
    Bundle, CssProcessor, IdentityProcessor, StylesheetBundler, StylesheetRoot,
};
use mokly_css::vite::{self, Transform};
use mokly_css::watch_inputs::WatchInputs;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

use crate::postcss::PostCss;
use crate::side::SideInputs;
use crate::sources::SideTree;
use crate::stylesheet_capture::{Capture, RecordingTree};
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheet_usage::BufferedUsage;
use crate::transformed_inputs::TransformedInputs;
use crate::watch_mapping::{self, Name, Reads};

pub(crate) struct Compilation {
    pub(crate) bundle: Bundle,
    pub(crate) capture: Capture,
}

/// A raw compiler fork and its usage buffer remain owned until ordered delivery.
pub(crate) struct DeferredCompiler {
    /// A plain-CSS compiler whose reads affect only this root's usage buffer.
    pub(crate) compiler: Arc<dyn RootCompiler>,
    /// Captured usage also survives a raw compiler failure or unwind.
    pub(crate) usage: Arc<BufferedUsage>,
}

#[cfg_attr(test, unimock::unimock(api = [CompileRoot, WatchFiles, LimitPlaces, WatchFolders, WatchDirectories, DeferRoot]))]
pub(crate) trait RootCompiler: Send + Sync {
    fn compile(&self, root: &StylesheetRoot) -> Result<Compilation>;
    fn watch_files(&self, files: &BTreeSet<String>) -> Result<WatchInputs> {
        Ok(WatchInputs {
            files: files.clone(),
            ..WatchInputs::default()
        })
    }
    /// Record the limited places of a stylesheet, before `watch_files` reads the state of each file.
    fn limit_places(&self, _places: &FailedLookups) -> Result<()> {
        Ok(())
    }
    /// Map the candidate Storybook folders of a stylesheet and the links on their way.
    fn watch_folders(&self, folders: &BTreeSet<String>) -> Result<WatchInputs> {
        self.watch_files(folders)
    }
    /// Map the lookup directories of a stylesheet, with the file names in each.
    fn watch_directories(
        &self,
        directories: BTreeMap<String, BTreeSet<String>>,
    ) -> Result<WatchInputs> {
        Ok(WatchInputs {
            directories,
            ..WatchInputs::default()
        })
    }
    /// Only a plain-CSS compiler with a replaceable usage collector can fork.
    fn deferred(&self) -> Option<DeferredCompiler> {
        None
    }
}

/// Attempt-local stylesheet reuse also identifies useful PostCSS preparation.
pub(crate) trait StylesheetPreparation: ClassMapCompiler {
    /// A retained PostCSS root whose current evidence rejects reuse.
    fn stale_postcss(&self) -> bool;
    /// Every compiled or reused root remains in this attempt's bounded store.
    fn kept_every_record(&self) -> bool;
}

pub(crate) struct CapturingCompiler {
    pub(crate) tree: Arc<dyn SourceTree>,
    pub(crate) root: PathBuf,
    pub(crate) resolution: Resolution,
    pub(crate) postcss: Option<Arc<PostCss>>,
    pub(crate) watch_sources: Option<Arc<dyn SourceTree>>,
    pub(crate) read_states: Option<Arc<ReadStates>>,
    pub(crate) side: SideInputs,
    /// Plain-CSS forks replace this side tree's usage without changing its snapshots.
    pub(crate) deferred_sources: Option<Arc<SideTree>>,
}

impl RootCompiler for CapturingCompiler {
    fn deferred(&self) -> Option<DeferredCompiler> {
        if self.postcss.is_some() {
            return None;
        }
        let mut sources = self.deferred_sources.as_deref()?.clone();
        let usage = Arc::new(BufferedUsage::new(sources.usage.clone()));
        sources.usage = usage.clone();
        Some(DeferredCompiler {
            compiler: Arc::new(Self {
                tree: Arc::new(sources),
                root: self.root.clone(),
                resolution: self.resolution.clone(),
                postcss: None,
                watch_sources: self.watch_sources.clone(),
                read_states: self.read_states.clone(),
                side: self.side.clone(),
                deferred_sources: None,
            }),
            usage,
        })
    }

    fn compile(&self, root: &StylesheetRoot) -> Result<Compilation> {
        self.compile_with(root, None, &TransformedInputs::default)
    }

    fn watch_files(&self, files: &BTreeSet<String>) -> Result<WatchInputs> {
        self.watched(files.iter().map(Name::from), None, &BTreeSet::new())
    }

    fn limit_places(&self, places: &FailedLookups) -> Result<()> {
        let names = places.keys().map(Name::from);
        self.watched(names, Some(places), &BTreeSet::new())?;
        Ok(())
    }

    fn watch_folders(&self, folders: &BTreeSet<String>) -> Result<WatchInputs> {
        self.watched(folders.iter().map(Name::folder), None, &BTreeSet::new())
    }

    fn watch_directories(
        &self,
        directories: BTreeMap<String, BTreeSet<String>>,
    ) -> Result<WatchInputs> {
        let Some(sources) = &self.watch_sources else {
            return Ok(WatchInputs::default());
        };
        watch_mapping::provided(watch_mapping::directories(
            &directories,
            &self.root,
            &self.side,
            sources.as_ref(),
        ))
    }
}

impl CapturingCompiler {
    /// `transformed` gives the inputs of the transforms of a root that fails.
    pub(crate) fn compile_with(
        &self,
        root: &StylesheetRoot,
        transform: Option<&dyn Transform>,
        transformed: &dyn Fn() -> TransformedInputs,
    ) -> Result<Compilation> {
        let tree = Arc::new(RecordingTree::new(self.tree.clone(), self.root.clone()));
        let resolver: Arc<dyn ImportResolver> = Arc::new(SourceResolver {
            tree: tree.clone(),
            repo_root: self.root.clone(),
            settings: self.resolution.clone(),
        });
        let postcss = match (&self.postcss, &root.postcss) {
            (Some(postcss), Some(module)) => {
                Some(postcss.for_root(module, tree.clone(), resolver.clone()))
            }
            _ => None,
        };
        let processor: Arc<dyn CssProcessor> = match &postcss {
            Some(postcss) => postcss.clone(),
            None => Arc::new(IdentityProcessor),
        };
        let compiler = Compiler {
            tree: tree.clone(),
            repo_root: self.root.clone(),
            resolver,
            processor,
        };
        let bundled = match transform {
            Some(transform) => vite::bundle(&compiler, root, transform).inspect(|bundle| {
                for path in bundle.rechecked_files() {
                    let _ = tree.digest(&self.root.join(path));
                }
            }),
            None => compiler.bundle(root),
        };
        let capture = tree.take();
        let mut bundle = match bundled {
            Ok(bundle) => bundle,
            Err(error) => {
                return Err(self.with_lookups(error, |sources, states| {
                    let plugins = postcss.as_ref().map(|postcss| postcss.lookups());
                    let (mut files, mut failed) = plugins.unwrap_or_default();
                    files.extend(self.captured(&capture));
                    let transformed = transformed();
                    files.extend(transformed.files);
                    failed.extend(transformed.failed);
                    let folders = postcss.as_ref().map(|postcss| postcss.folders());
                    let replaced = postcss.map(|postcss| postcss.replaced(sources, states));
                    let mut replaced = replaced.unwrap_or_default();
                    replaced.extend(transformed.replaced);
                    TransformedInputs {
                        files,
                        failed,
                        reported: folders.unwrap_or_default(),
                        replaced,
                        ..transformed
                    }
                }));
            }
        };
        bundle.resolution_files.extend(self.captured(&capture));
        Ok(Compilation { bundle, capture })
    }

    /// Map `files`, with the states that a failed sidecar request gave for some of them.
    /// `replaced` names the files that changed after a compiler read them.
    pub(crate) fn watched<'n>(
        &self,
        files: impl IntoIterator<Item = Name<'n>>,
        failed: Option<&FailedLookups>,
        replaced: &BTreeSet<String>,
    ) -> Result<WatchInputs> {
        let Some(sources) = &self.watch_sources else {
            return Ok(WatchInputs::default());
        };
        let reads = self.read_states.as_deref().map(|states| Reads {
            states,
            consumed: None,
            failed,
            moved: Vec::new(),
            replaced: replaced.iter().map(String::as_str).collect(),
        });
        let sources = sources.as_ref();
        watch_mapping::provided(watch_mapping::inputs(
            files,
            &self.root,
            &self.side,
            sources,
            reads.as_ref(),
        ))
    }

    /// The logical name of each file that a compile read or looked for.
    fn captured(&self, capture: &Capture) -> impl Iterator<Item = String> {
        capture
            .stamp
            .files
            .keys()
            .chain(capture.stamp.unretained.keys())
            .chain(capture.stamp.projections.keys())
            .map(|path| {
                path.strip_prefix(&self.root)
                    .unwrap_or(path)
                    .to_string_lossy()
                    .replace('\\', "/")
            })
    }

    /// Give a failure the watch paths of its compile. Only a Serve head records them.
    /// The failure stays as it is when its paths cannot be mapped.
    /// `inputs` gives the files that the compile read or looked for, and those of a failed
    /// sidecar request with their states, and the files that changed after a transform. It reads
    /// the current files from its first argument, and records their states in the second one.
    fn with_lookups(
        &self,
        error: CssError,
        inputs: impl FnOnce(&dyn SourceTree, &ReadStates) -> TransformedInputs,
    ) -> CssError {
        let (Some(reads), Some(sources)) = (&self.read_states, &self.watch_sources) else {
            return error;
        };
        let TransformedInputs {
            mut files,
            folders,
            failed,
            reported,
            replaced,
        } = inputs(sources.as_ref(), reads);
        if failed.is_empty() && !error.repairable() {
            return error;
        }
        files.extend(failed.keys().cloned());
        let names = files.iter().map(Name::from);
        let names = names.chain(folders.iter().map(Name::folder));
        match self.watched(names, Some(&failed), &replaced) {
            Ok(inputs) => CssError::Repairable {
                source: Box::new(error),
                lookups: Box::new(CompileLookups {
                    inputs,
                    reported,
                    reads: reads.clone(),
                }),
            },
            Err(_) => error,
        }
    }
}

#[cfg(test)]
#[path = "_tests_/stylesheet_watch_tests.rs"]
mod stylesheet_watch_tests;

#[cfg(test)]
#[path = "_tests_/stylesheet_deferred_tests.rs"]
mod stylesheet_deferred_tests;
