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
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::vite_css::{TransformViteCss, ViteCssOwner};
use mokly_sidecar::vite_env::ViteEnvInput;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::SourceTree;

use crate::bundle_inputs;
use crate::changed_layouts::{self, ChangedLayouts, Digests, LayoutRequest};
use crate::dependency_usage::DependencyUsage;
use crate::error::RenderError;
use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::storybook_links::FolderLinks;
use crate::stylesheet_compiler::{Compilation, TransformedInputs};

pub(crate) struct ViteStylesheets {
    pool: Arc<dyn SidecarPool>,
    usage: Arc<dyn DependencyUsage>,
    root: PathBuf,
    tree: Arc<dyn SourceTree>,
    side: SideInputs,
    setup: Bundle,
    /// None when no rebuild follows.
    changed_layouts: Option<Arc<ChangedLayouts>>,
    folder_links: Option<Arc<FolderLinks>>,
    /// Each transformed stylesheet, by the owner of its setup and by its path.
    transformed: Mutex<BTreeMap<Option<ViteCssOwner>, Transforms>>,
    /// The layout files that changed after a transform read them, and that start a rebuild.
    replaced: Mutex<BTreeSet<String>>,
}

type Transforms = BTreeMap<String, Arc<Transformed>>;

struct Transformed {
    stylesheet: Arc<Stylesheet>,
    env: Vec<ViteEnvInput>,
    storybook_setups: BTreeMap<String, Option<String>>,
    /// The names in each directory where a new file can change a lookup.
    directories: BTreeMap<String, Vec<String>>,
    /// The digest to compare with the disk, for each layout file that changed during the
    /// transform. Empty when no rebuild follows.
    changed_layouts: Digests,
}

impl ViteStylesheets {
    pub(crate) fn new(runtime: &Runtime, config: &ResolvedConfig, side: &SideInputs) -> Self {
        Self {
            pool: runtime.pool.clone(),
            usage: runtime.dependency_usage.clone(),
            root: config.repo_root.clone(),
            tree: runtime.inventory_tree.clone(),
            side: side.clone(),
            setup: bundle_inputs::params(config, &[], side),
            changed_layouts: runtime.changed_layouts.clone(),
            folder_links: runtime.folder_links.clone(),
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
    stylesheets: &'a ViteStylesheets,
    owner: Option<ViteCssOwner>,
    fresh: bool,
    used: Mutex<Vec<Arc<Transformed>>>,
    /// The files that a failed transform read or looked for.
    failed: Mutex<FailedLookups>,
}

impl RootStylesheets<'_> {
    fn used(&self) -> MutexGuard<'_, Vec<Arc<Transformed>>> {
        self.used.lock().unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn inputs(&self) -> TransformedInputs {
        let mut inputs = BTreeSet::new();
        for result in self.used().iter() {
            let stylesheet = &result.stylesheet;
            let files = stylesheet.dependencies.keys();
            let files = files.chain(stylesheet.metadata.keys());
            inputs.extend(files.chain(result.storybook_setups.keys()).cloned());
            if let Some(links) = &self.stylesheets.folder_links {
                let root = &self.stylesheets.root;
                let folders = result.storybook_setups.keys();
                let folders: Vec<_> = folders.map(|folder| root.join(folder)).collect();
                inputs.extend(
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
            failed: failed.clone(),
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
        let mut layouts = BTreeMap::new();
        for result in self.used().iter() {
            let stamp = &mut compilation.capture.stamp;
            stamp.vite_env.extend(result.env.iter().cloned());
            for (path, digest) in &result.changed_layouts {
                let other = layouts.insert(path, digest);
                compilation.capture.consistent &= other.is_none_or(|other| other == digest);
                stamp.files.insert(root.join(path), digest.clone());
            }
            for (path, _) in result
                .stylesheet
                .metadata
                .iter()
                .filter(|(_, digest)| digest.is_none())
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
                compilation.bundle.resolution_files.insert(path.clone());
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
        let file = match input
            .side
            .physical_source(path, input.tree.as_ref(), &input.root)
        {
            Ok(file) => file,
            Err(source) => {
                return Err(InternalError::Provider {
                    source: Box::new(source),
                }
                .into());
            }
        };
        let request = Call::TransformViteCss(TransformViteCss {
            setup: input.setup.clone(),
            owner: self.owner.clone(),
            stylesheet: path.into(),
            file: file.to_string_lossy().into_owned(),
        });
        let mut result = match input.pool.request(request) {
            Ok(MethodResult::ViteCss(result)) => result,
            Ok(_) => return Err(protocol_error()),
            Err(source) => {
                let source = RenderError::Sidecar { source };
                let lookups = source.sidecar_lookups().cloned().unwrap_or_default();
                *self.failed.lock().unwrap_or_else(|e| e.into_inner()) = lookups;
                return Err(match source.diagnostic() {
                    Some(source) => CssError::Runtime { source },
                    None => InternalError::Provider {
                        source: Box::new(source),
                    }
                    .into(),
                });
            }
        };
        if let Some(links) = &input.folder_links {
            let folders = result.storybook_setups.keys();
            links.record(&input.root, folders, &result.storybook_links);
        }
        for path in result.dependencies.keys() {
            input.usage.record(&input.side.dependency_aliases, path);
        }
        let layouts = input.changed_layouts.as_deref();
        let request = LayoutRequest::Stylesheet {
            owner: self.owner.clone(),
            path: path.into(),
        };
        let (changed_layouts, replaced) =
            changed_layouts::settle_stylesheet(layouts, request, &mut result);
        input.replacing().extend(replaced);
        let stylesheet = Arc::new(Stylesheet {
            text: result.text,
            class_map: result.class_map,
            named_exports: result.named_exports,
            source_digest: result.source_digest,
            dependencies: result.dependencies,
            imported_by: result.imported_by,
            metadata: result.metadata_inputs,
        });
        let result = Arc::new(Transformed {
            stylesheet: stylesheet.clone(),
            env: result.env_inputs.unwrap_or_default(),
            storybook_setups: result.storybook_setups,
            directories: result.metadata_directories,
            changed_layouts,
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
