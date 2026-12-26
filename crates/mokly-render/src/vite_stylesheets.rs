//! Run native stylesheet transforms with the render side's selected installation.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::delivery_record::physical_path;
use mokly_css::error::{CssError, InternalError, Result};
use mokly_css::types::{StylesheetRoot, ViteStylesheetFolder};
use mokly_css::vite::{Stylesheet, Transform, css_module};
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
use crate::stylesheet_compiler::Compilation;

pub(crate) struct ViteStylesheets {
    pool: Arc<dyn SidecarPool>,
    usage: Arc<dyn DependencyUsage>,
    root: PathBuf,
    tree: Arc<dyn SourceTree>,
    side: SideInputs,
    setup: Bundle,
    changed_layouts: Arc<ChangedLayouts>,
    watched: bool,
    /// Each transformed stylesheet, by the owner of its setup and by its path.
    transformed: Mutex<BTreeMap<Option<ViteCssOwner>, BTreeMap<String, Transformed>>>,
}

struct Transformed {
    stylesheet: Arc<Stylesheet>,
    env: Vec<ViteEnvInput>,
    storybook_setups: BTreeMap<String, Option<String>>,
    /// The names in each directory where a new file can change a lookup.
    directories: BTreeMap<String, Vec<String>>,
    /// The digest to compare with the disk, for each layout file that changed during the
    /// transform of a watched side.
    changed_layouts: Digests,
    /// The files of `changed_layouts` whose digest is the one that the transform read.
    replaced: BTreeSet<String>,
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
            watched: runtime.watch_stylesheets,
            transformed: Mutex::default(),
        }
    }

    /// The files that the finished transforms of a root read or looked for.
    pub(crate) fn inputs(&self, root: &StylesheetRoot) -> BTreeSet<String> {
        let owner = owner(root.vite_folder.as_ref());
        let transformed = self
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let results = root
            .stylesheets
            .iter()
            .filter_map(|path| transformed.get(&owner)?.get(path));
        results
            .flat_map(|result| {
                let stylesheet = &result.stylesheet;
                stylesheet
                    .dependencies
                    .keys()
                    .chain(stylesheet.metadata.keys())
                    .chain(result.storybook_setups.keys())
            })
            .cloned()
            .collect()
    }

    /// The files that changed after a finished transform read them, and that start a rebuild.
    pub(crate) fn replaced(&self) -> BTreeSet<String> {
        let transformed = self
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let results = transformed.values().flat_map(BTreeMap::values);
        results
            .flat_map(|result| result.replaced.iter().cloned())
            .collect()
    }

    /// Retain the selected transforms' environment, missing inputs, lookup directories, and
    /// folder probes. A directory that changed between two transforms of the root gets no
    /// names, so the record is stale until the build settles the directory.
    pub(crate) fn record_inputs(&self, root: &StylesheetRoot, compilation: &mut Compilation) {
        let owner = owner(root.vite_folder.as_ref());
        let transformed = self
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let results = root
            .stylesheets
            .iter()
            .filter(|path| {
                let physical = |path: &str| physical_path(self.tree.as_ref(), &self.root, path);
                !root.excluded.holds(path, css_module(path), physical)
            })
            .filter_map(|path| transformed.get(&owner)?.get(path));
        let mut layouts = BTreeMap::new();
        for result in results {
            let stamp = &mut compilation.capture.stamp;
            stamp.vite_env.extend(result.env.iter().cloned());
            for (path, digest) in &result.changed_layouts {
                let path = self.root.join(path);
                let other = layouts.insert(path.clone(), digest);
                compilation.capture.consistent &= other.is_none_or(|other| other == digest);
                stamp.files.insert(path, digest.clone());
            }
            for (path, _) in result
                .stylesheet
                .metadata
                .iter()
                .filter(|(_, digest)| digest.is_none())
            {
                if let Some(current) = stamp.files.insert(self.root.join(path), None) {
                    compilation.capture.consistent &= current.is_none();
                }
            }
            for (path, names) in &result.directories {
                let names = Some(names.iter().map(PathBuf::from).collect());
                let kept = stamp
                    .memberships
                    .entry(self.root.join(path))
                    .or_insert_with(|| names.clone());
                if *kept != names {
                    *kept = None;
                }
            }
            for (path, target) in &result.storybook_setups {
                stamp.storybook_setups.insert(
                    self.root.join(path),
                    target.as_ref().map(|name| self.root.join(name)),
                );
                compilation.bundle.resolution_files.insert(path.clone());
            }
        }
    }

    /// The transform of the roots whose setup `folder` gives.
    pub(crate) fn for_root(&self, folder: Option<&ViteStylesheetFolder>) -> RootStylesheets<'_> {
        RootStylesheets {
            stylesheets: self,
            owner: owner(folder),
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

pub(crate) struct RootStylesheets<'a> {
    stylesheets: &'a ViteStylesheets,
    owner: Option<ViteCssOwner>,
}

impl Transform for RootStylesheets<'_> {
    fn stylesheet(&self, path: &str) -> Result<Arc<Stylesheet>> {
        let input = self.stylesheets;
        let mut transformed = input
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let transformed = transformed.entry(self.owner.clone()).or_default();
        if let Some(result) = transformed.get(path) {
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
                return Err(match source.diagnostic() {
                    Some(source) => CssError::Runtime { source },
                    None => InternalError::Provider {
                        source: Box::new(source),
                    }
                    .into(),
                });
            }
        };
        for path in result.dependencies.keys() {
            input.usage.record(&input.side.dependency_aliases, path);
        }
        let changed: Vec<_> = result.changed_layouts.keys().cloned().collect();
        let settled = input.changed_layouts.settled(
            LayoutRequest::Stylesheet {
                owner: self.owner.clone(),
                path: path.into(),
            },
            result.changed_layouts,
            input.watched,
        );
        changed_layouts::replace(&mut result.metadata_inputs, &settled);
        let changed_layouts: Digests = changed
            .into_iter()
            .filter(|_| input.watched)
            .filter_map(|path| {
                let digest = result.metadata_inputs.get(&path)?.clone();
                Some((path, digest))
            })
            .collect();
        let replaced = changed_layouts
            .keys()
            .filter(|path| !settled.contains_key(*path))
            .cloned()
            .collect();
        let stylesheet = Arc::new(Stylesheet {
            text: result.text,
            class_map: result.class_map,
            named_exports: result.named_exports,
            source_digest: result.source_digest,
            dependencies: result.dependencies,
            imported_by: result.imported_by,
            metadata: result.metadata_inputs,
        });
        transformed.insert(
            path.into(),
            Transformed {
                stylesheet: stylesheet.clone(),
                env: result.env_inputs.unwrap_or_default(),
                storybook_setups: result.storybook_setups,
                directories: result.metadata_directories,
                changed_layouts,
                replaced,
            },
        );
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
