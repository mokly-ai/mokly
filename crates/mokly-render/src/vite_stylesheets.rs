//! Run native stylesheet transforms with the render side's selected installation.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::error::{CssError, InternalError, Result};
use mokly_css::types::ViteStylesheetFolder;
use mokly_css::vite::{Stylesheet, Transform};
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::methods::{Bundle, Call};
use mokly_sidecar::vite_css::{TransformViteCss, ViteCssOwner};
use mokly_sidecar::vite_env::ViteEnvInput;
use mokly_sidecar::wire::MethodResult;

use crate::bundle_inputs;
use crate::changed_layouts::{self, Digests, LayoutRequest};
use crate::changed_layouts_failure::settle_failure;
use crate::error::RenderError;
use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::stylesheet_compiler::Compilation;
use crate::transformed_inputs::TransformedInputs;

pub(crate) struct ViteStylesheets {
    pub(crate) runtime: Runtime,
    pub(crate) root: PathBuf,
    side: SideInputs,
    setup: Bundle,
    /// Each transformed stylesheet, by the owner of its setup and by its path.
    transformed: Mutex<BTreeMap<Option<ViteCssOwner>, Transforms>>,
    /// The layout files that changed after a transform read them, and that start a rebuild.
    replaced: Mutex<BTreeSet<String>>,
}

type Transforms = BTreeMap<String, Arc<Transformed>>;

pub(crate) struct Transformed {
    pub(crate) stylesheet: Arc<Stylesheet>,
    env: Vec<ViteEnvInput>,
    limited_places: BTreeSet<String>,
    storybook_setups: BTreeMap<String, Option<String>>,
    /// The names in each directory where a new file can change a lookup.
    directories: BTreeMap<String, Vec<String>>,
    /// The digest to compare with the disk, for each layout file that changed during the
    /// transform. Empty when no rebuild follows.
    pub(crate) changed_layouts: Digests,
    /// Those of them that the request was expected to change, with the series of the write.
    pub(crate) rewritten: BTreeMap<String, u64>,
}

impl ViteStylesheets {
    pub(crate) fn new(runtime: &Runtime, config: &ResolvedConfig, side: &SideInputs) -> Self {
        Self {
            runtime: runtime.clone(),
            root: config.repo_root.clone(),
            side: side.clone(),
            setup: bundle_inputs::params(config, &[], side),
            transformed: Mutex::default(),
            replaced: Mutex::default(),
        }
    }

    fn replacing(&self) -> MutexGuard<'_, BTreeSet<String>> {
        self.replaced
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    /// The layout files that changed after a finished transform read them, and that start a
    /// rebuild.
    pub(crate) fn replaced(&self) -> BTreeSet<String> {
        self.replacing().clone()
    }

    /// The transform of the roots whose setup `folder` gives. A `fresh` one runs each transform
    /// again and takes no result of an earlier compile.
    pub(crate) fn for_root(
        &self,
        folder: Option<&ViteStylesheetFolder>,
        fresh: bool,
    ) -> RootStylesheets<'_> {
        RootStylesheets {
            stylesheets: self,
            owner: owner(folder),
            fresh,
            used: Mutex::default(),
            failed: Mutex::default(),
        }
    }
}

/// The owner of the setup that transforms a root: the graph that imports it, or the
/// owner part of a stylesheet that no graph imports.
fn owner(folder: Option<&ViteStylesheetFolder>) -> Option<ViteCssOwner> {
    match folder? {
        ViteStylesheetFolder::Standard(name)
        | ViteStylesheetFolder::PrefixedRenderer { graph: name, .. } => {
            Some(ViteCssOwner::Graph { name: name.clone() })
        }
        ViteStylesheetFolder::Part(index) => Some(ViteCssOwner::Part { index: *index }),
    }
}

/// The transforms of one compile of one root. Another root of the same owner can replace a
/// shared transform at any time, so the compile keeps the results that its CSS holds.
pub(crate) struct RootStylesheets<'a> {
    pub(crate) stylesheets: &'a ViteStylesheets,
    owner: Option<ViteCssOwner>,
    fresh: bool,
    used: Mutex<Vec<Arc<Transformed>>>,
    /// The files that a failed transform read or looked for.
    failed: Mutex<FailedLookups>,
}

impl RootStylesheets<'_> {
    pub(crate) fn used(&self) -> MutexGuard<'_, Vec<Arc<Transformed>>> {
        self.used.lock().unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn inputs(&self) -> TransformedInputs {
        let mut inputs = BTreeSet::new();
        let mut way = BTreeSet::new();
        for result in self.used().iter() {
            let stylesheet = &result.stylesheet;
            let files = stylesheet.dependencies.keys();
            inputs.extend(files.chain(stylesheet.metadata.keys()).cloned());
            way.extend(result.storybook_setups.keys().cloned());
            if let Some(links) = &self.stylesheets.runtime.folder_links {
                let root = &self.stylesheets.root;
                let folders = result.storybook_setups.keys();
                let folders: Vec<_> = folders.map(|folder| root.join(folder)).collect();
                way.extend(
                    links
                        .paths(&folders)
                        .iter()
                        .map(|path| relative(path, root)),
                );
            }
        }
        let failed = self.failed.lock().unwrap_or_else(|e| e.into_inner());
        TransformedInputs {
            files: inputs,
            folders: way,
            failed: failed.clone(),
            reported: BTreeSet::new(),
            replaced: self.stylesheets.replaced(),
        }
    }

    /// Retain the environment, missing inputs, lookup directories, and folder probes of the
    /// transforms. A directory that changed between two transforms gets no names, so the record
    /// is stale until the build settles the directory. Return whether all transforms used the
    /// same Storybook folders. The record of a root that mixes two folders serves no later build.
    pub(crate) fn record_inputs(&self, compilation: &mut Compilation) -> bool {
        let root = &self.stylesheets.root;
        let mut same_folders = true;
        self.record_layouts(compilation);
        for result in self.used().iter() {
            let stamp = &mut compilation.capture.stamp;
            stamp.vite_env.extend(result.env.iter().cloned());
            stamp
                .limited_places
                .extend(result.limited_places.iter().cloned());
            for (path, _) in result
                .stylesheet
                .metadata
                .iter()
                .filter(|(_, digest)| digest.is_none())
                .filter(|(path, _)| !compilation.capture.rewritten.contains_key(*path))
            {
                if let Some(current) = stamp.files.insert(root.join(path), None) {
                    compilation.capture.consistent &= current.is_none();
                }
            }
            for (path, names) in &result.directories {
                let names = Some(names.iter().map(PathBuf::from).collect());
                let kept = stamp
                    .memberships
                    .entry(root.join(path))
                    .or_insert_with(|| names.clone());
                if *kept != names {
                    *kept = None;
                }
            }
            for (path, target) in &result.storybook_setups {
                let target = target.as_ref().map(|name| root.join(name));
                let current = stamp
                    .storybook_setups
                    .insert(root.join(path), target.clone());
                same_folders &= current.is_none_or(|current| current == target);
            }
        }
        compilation.capture.consistent &= same_folders;
        same_folders
    }
}

impl Transform for RootStylesheets<'_> {
    fn stylesheet(&self, path: &str) -> Result<Arc<Stylesheet>> {
        let input = self.stylesheets;
        let mut transformed = input
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let transformed = transformed.entry(self.owner.clone()).or_default();
        if !self.fresh
            && let Some(result) = transformed.get(path)
        {
            self.used().push(result.clone());
            return Ok(result.stylesheet.clone());
        }
        let file = match input.side.physical_source(
            path,
            input.runtime.inventory_tree.as_ref(),
            &input.root,
        ) {
            Ok(file) => file,
            Err(source) => {
                return Err(InternalError::Provider {
                    source: Box::new(source),
                }
                .into());
            }
        };
        let layouts = input.runtime.changed_layouts.as_deref();
        let request = LayoutRequest::Stylesheet {
            owner: self.owner.clone(),
            path: path.into(),
        };
        let call = Call::TransformViteCss(TransformViteCss {
            setup: input.setup.clone(),
            owner: self.owner.clone(),
            stylesheet: path.into(),
            file: file.to_string_lossy().into_owned(),
            expected_writes: layouts.map(|layouts| layouts.expected(&request)),
        });
        let mut result = match input.runtime.pool.request(call) {
            Ok(MethodResult::ViteCss(result)) => result,
            Ok(_) => return Err(protocol_error()),
            Err(source) => {
                let source = RenderError::Sidecar { source };
                let lookups = source.sidecar_lookups().cloned().unwrap_or_default();
                *self.failed.lock().unwrap_or_else(|e| e.into_inner()) = lookups;
                let (runtime, side) = (&input.runtime, &input.side);
                settle_failure(runtime, request, &source, side, &input.root);
                return Err(source.into_transform());
            }
        };
        if let Some(links) = &input.runtime.folder_links {
            let folders = result.storybook_setups.keys();
            links.record(&input.root, folders, &result.storybook_links);
        }
        for path in result.dependencies.keys() {
            input
                .runtime
                .dependency_usage
                .record(&input.side.dependency_aliases, path);
        }
        let (changed_layouts, replaced) =
            changed_layouts::settle_stylesheet(layouts, request, &mut result);
        let writes = layouts.map(|layouts| layouts.writes()).unwrap_or_default();
        let rewritten = changed_layouts
            .keys()
            .filter(|path| !replaced.contains(path))
            .filter_map(|path| Some((path.clone(), writes.get(path)?.series)))
            .collect();
        input.replacing().extend(replaced);
        result.late_inputs.append(&mut result.written_inputs);
        let stylesheet = Arc::new(Stylesheet {
            text: result.text,
            class_map: result.class_map,
            named_exports: result.named_exports,
            source_digest: result.source_digest,
            dependencies: result.dependencies,
            imported_by: result.imported_by,
            import_links: result.import_links,
            metadata: result.metadata_inputs,
            loaded: result.late_inputs.into_iter().collect(),
        });
        let result = Arc::new(Transformed {
            stylesheet: stylesheet.clone(),
            env: result.env_inputs.unwrap_or_default(),
            limited_places: result.limited_places,
            storybook_setups: result.storybook_setups,
            directories: result.metadata_directories,
            changed_layouts,
            rewritten,
        });
        self.used().push(result.clone());
        transformed.insert(path.into(), result);
        Ok(stylesheet)
    }
}

fn protocol_error() -> CssError {
    InternalError::Provider {
        source: Box::new(std::io::Error::other(
            "expected an inline Vite stylesheet result",
        )),
    }
    .into()
}
