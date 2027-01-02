//! A watched project whose requests write one layout file.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_css::types::StylesheetRoot;
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_model::material::digest;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::ViteCss;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::error::{Result, SourceError};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::changed_layouts::{LayoutRequest, settle_stylesheet};
use crate::runtime::Runtime;
use crate::stylesheets;

const LAYOUT: &str = "packages/local/layout.json";
/// The bundle of the modules writes the layout file.
pub(super) const MODULE: &str = "module";
const SOURCE: &str = ".theme { color: teal }";

/// A stylesheet that removes the layout file in each transform.
pub(super) const REMOVER: &str = "remover.css";

/// The layout file, which is absent when it has no text, the stylesheets that write it in each
/// transform, and the transforms.
#[derive(Clone)]
pub(super) struct Disk {
    layout: Arc<Mutex<String>>,
    pub(super) writers: Arc<Mutex<Vec<&'static str>>>,
    transforms: Arc<Mutex<Vec<String>>>,
}

impl Disk {
    pub(super) fn save(&self, text: &str) {
        *self.layout.lock().unwrap() = text.into();
    }

    fn read(&self, path: &Path) -> Result<String> {
        if !path.ends_with(LAYOUT) {
            return Ok(SOURCE.into());
        }
        let text = self.layout.lock().unwrap().clone();
        if text.is_empty() {
            return Err(SourceError::Io {
                operation: "read",
                path: path.into(),
                source: std::io::ErrorKind::NotFound.into(),
            });
        }
        Ok(text)
    }

    fn tree(&self) -> Arc<dyn SourceTree> {
        let (read, hashed) = (self.clone(), self.clone());
        let tree = Unimock::new((
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    Ok(path.extension().map(|_| Node {
                        identity: path.into(),
                        lexical_kind: FileKind::File,
                        kind: FileKind::File,
                    }))
                }),
            SourceTreeMock::read
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| Ok(read.read(path)?.into_bytes()))),
            SourceTreeMock::digest
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    Ok(digest(hashed.read(path)?.as_bytes()))
                })),
            SourceTreeMock::observe_inputs
                .each_call(matching!(_, _))
                .answers(&|_, _, _| Ok(())),
        ));
        Arc::new(tree.no_verify_in_drop())
    }

    /// Transform a stylesheet that finds the layout file.
    fn transform(&self, stylesheet: &str) -> ViteCss {
        let mut transforms = self.transforms.lock().unwrap();
        transforms.push(stylesheet.into());
        let mut layout = self.layout.lock().unwrap();
        let state = |text: &str| (!text.is_empty()).then(|| digest(text.as_bytes()));
        let read = state(&layout);
        let mut changed_layouts = BTreeMap::new();
        if self.writers.lock().unwrap().contains(&stylesheet) {
            layout.push(' ');
            changed_layouts.insert(LAYOUT.into(), state(&layout));
        }
        if stylesheet == REMOVER {
            layout.clear();
            changed_layouts.insert(LAYOUT.into(), None);
        }
        ViteCss {
            changed_layouts,
            text: SOURCE.into(),
            class_map: BTreeMap::new(),
            named_exports: BTreeMap::new(),
            source_digest: digest(SOURCE.as_bytes()),
            dependencies: BTreeMap::new(),
            imported_by: BTreeMap::new(),
            import_links: Vec::new(),
            metadata_inputs: BTreeMap::from([(LAYOUT.into(), read)]),
            late_inputs: Vec::new(),
            limited_places: Default::default(),
            written_inputs: Vec::new(),
            metadata_directories: BTreeMap::new(),
            changed_directories: BTreeMap::new(),
            storybook_setups: BTreeMap::new(),
            storybook_links: BTreeMap::new(),
            env_inputs: None,
        }
    }
}

pub(super) struct Project {
    pub(super) disk: Disk,
    runtime: Runtime,
    pub(super) roots: Vec<StylesheetRoot>,
    /// The layout file that a person saves after the next build starts.
    pub(super) late_save: Option<&'static str>,
}

pub(super) fn roots(stylesheets: &[&[&str]]) -> Vec<StylesheetRoot> {
    let root = |stylesheets: &&[&str]| StylesheetRoot {
        path: stylesheets.join("-"),
        stylesheets: stylesheets.iter().map(|path| (*path).into()).collect(),
        excluded: Default::default(),
        vite_folder: None,
        local_css: false,
        postcss: None,
    };
    stylesheets.iter().map(root).collect()
}

impl Project {
    /// A watched project with one root for each list of stylesheets.
    pub(super) fn new(stylesheets: &[&[&str]], writers: &[&'static str]) -> Self {
        let disk = Disk {
            layout: Arc::new(Mutex::new("layout".into())),
            writers: Arc::new(Mutex::new(writers.into())),
            transforms: Arc::default(),
        };
        let sidecar = disk.clone();
        let pool = Unimock::new(
            PoolMock::request
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, call| {
                    let Call::TransformViteCss(call) = call else {
                        panic!("a stylesheet needs only its transform");
                    };
                    Ok(MethodResult::ViteCss(sidecar.transform(&call.stylesheet)))
                })),
        );
        let runtime = Runtime::new(
            disk.tree(),
            disk.tree(),
            Arc::new(Unimock::new(())),
            Arc::new(pool.no_verify_in_drop()),
            Arc::new(Unimock::new(())),
            Arc::new(Unimock::new(())),
            "test".into(),
            None,
        )
        .with_layout_rebuilds();
        Self {
            roots: roots(stylesheets),
            late_save: None,
            disk,
            runtime,
        }
    }

    /// Two builds compile each writer, and the next one compiles nothing.
    pub(super) fn settle(&mut self) {
        let builds = [(); 3].map(|()| self.build());
        assert_eq!(builds[2], [""; 0]);
    }

    /// Build each root once, and give the stylesheets that the build transformed.
    pub(super) fn build(&mut self) -> Vec<String> {
        self.runtime.tree = Arc::new(SourceSnapshot::new(self.disk.tree()));
        let config = ResolvedConfig {
            input: Config {
                compiler: serde_json::from_value("vite".into()).unwrap(),
                ..Config::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: ResolvedModules::default(),
            authored_inputs: vec![],
            roots: vec![],
        };
        let side = self.runtime.side(&config);
        let compiler = stylesheets::attempt(&self.runtime, &config, &side).compiler;
        if let Some(text) = self.late_save.take() {
            self.disk.save(text);
        }
        if self.disk.writers.lock().unwrap().contains(&MODULE) {
            // The check of the last bundle reads the file before the next bundle writes it.
            let layout = config.repo_root.join(LAYOUT);
            self.runtime.tree.digest(&layout).unwrap();
            let mut result = self.disk.transform(MODULE);
            let layouts = self.runtime.changed_layouts.as_deref();
            settle_stylesheet(layouts, LayoutRequest::Bundle, &mut result);
        }
        for root in &self.roots {
            compiler.bundle(root).unwrap();
        }
        std::mem::take(&mut *self.disk.transforms.lock().unwrap())
    }
}
