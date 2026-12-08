//! Run native stylesheet transforms with the render side's selected installation.

use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::error::{CssError, InternalError, Result};
use mokly_css::types::StylesheetRoot;
use mokly_css::vite::{Stylesheet, Transform};
use mokly_sidecar::methods::{Bundle, Call};
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::vite_css::TransformViteCss;
use mokly_sidecar::vite_env::ViteEnvInput;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::SourceTree;

use crate::bundle_inputs;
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
    standalone_roots: Vec<(PathBuf, String)>,
    transformed: Mutex<BTreeMap<Option<String>, BTreeMap<String, Transformed>>>,
}

struct Transformed {
    stylesheet: Arc<Stylesheet>,
    env: Vec<ViteEnvInput>,
    storybook_setups: BTreeMap<String, Option<String>>,
}

impl ViteStylesheets {
    pub(crate) fn new(runtime: &Runtime, config: &ResolvedConfig, side: &SideInputs) -> Self {
        let setup = bundle_inputs::params(config, &[], side);
        let mut standalone_roots = Vec::new();
        let folders: BTreeSet<_> = setup.parts.iter().map(|part| &part.storybook).collect();
        if setup.vite_inputs.is_some() && folders.len() > 1 {
            standalone_roots.extend(
                config
                    .roots
                    .iter()
                    .map(|root| (root.directory.clone(), root.storybook.as_str().to_owned())),
            );
            standalone_roots.sort_by_key(|(directory, _)| Reverse(directory.components().count()));
        }
        Self {
            pool: runtime.pool.clone(),
            usage: runtime.dependency_usage.clone(),
            root: config.repo_root.clone(),
            tree: runtime.inventory_tree.clone(),
            side: side.clone(),
            setup,
            standalone_roots,
            transformed: Mutex::default(),
        }
    }

    /// Effective roots that can change a standalone stylesheet's cache identity.
    pub(crate) fn standalone_roots(&self) -> &[(PathBuf, String)] {
        &self.standalone_roots
    }

    fn root_folder(&self, stylesheet: &str) -> Option<String> {
        let file = self.root.join(stylesheet);
        let mut roots = self
            .standalone_roots
            .iter()
            .filter(|(dir, _)| file.starts_with(dir));
        let (directory, folder) = roots.next()?;
        roots
            .take_while(|(dir, _)| dir == directory)
            .all(|(_, candidate)| candidate == folder)
            .then(|| folder.clone())
    }

    /// Retain the selected transforms' environment, missing inputs, and folder probes.
    pub(crate) fn record_inputs(&self, root: &StylesheetRoot, compilation: &mut Compilation) {
        let folder = root
            .vite_folder
            .as_ref()
            .map(|folder| folder.path().to_owned());
        let transformed = self
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let results = root
            .stylesheets
            .iter()
            .filter(|path| !root.excluded.contains(*path))
            .filter_map(|path| transformed.get(&folder)?.get(path));
        for result in results {
            let stamp = &mut compilation.capture.stamp;
            stamp.vite_env.extend(result.env.iter().cloned());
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
            for (path, target) in &result.storybook_setups {
                stamp.storybook_setups.insert(
                    self.root.join(path),
                    target.as_ref().map(|name| self.root.join(name)),
                );
                compilation.bundle.resolution_files.insert(path.clone());
            }
        }
    }

    pub(crate) fn for_folder<'a>(&'a self, folder: Option<&'a str>) -> FolderStylesheets<'a> {
        FolderStylesheets {
            stylesheets: self,
            folder,
        }
    }
}

pub(crate) struct FolderStylesheets<'a> {
    stylesheets: &'a ViteStylesheets,
    folder: Option<&'a str>,
}

impl Transform for FolderStylesheets<'_> {
    fn stylesheet(&self, path: &str) -> Result<Arc<Stylesheet>> {
        let input = self.stylesheets;
        let mut transformed = input
            .transformed
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let folder = self.folder.map(str::to_owned);
        let transformed = transformed.entry(folder.clone()).or_default();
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
            root_storybook_folder: if folder.is_none() {
                input.root_folder(path)
            } else {
                None
            },
            storybook_folder: folder,
            stylesheet: path.into(),
            file: file.to_string_lossy().into_owned(),
        });
        let result = match input.pool.request(request) {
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
