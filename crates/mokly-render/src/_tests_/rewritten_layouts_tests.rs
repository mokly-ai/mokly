//! Requests of one build that each write the same layout file with other bytes.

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
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::changed_layouts::{LayoutRequest, settle_stylesheet};
use crate::runtime::Runtime;
use crate::stylesheets;

const LAYOUT: &str = "packages/local/layout.json";
/// The bundle of the modules writes the layout file.
const MODULE: &str = "module";
const SOURCE: &str = ".theme { color: teal }";

/// The layout file, the stylesheets that write it in each transform, and the transforms.
#[derive(Clone)]
struct Disk {
    layout: Arc<Mutex<String>>,
    writers: Arc<Mutex<Vec<&'static str>>>,
    transforms: Arc<Mutex<Vec<String>>>,
}

impl Disk {
    fn save(&self, text: &str) {
        *self.layout.lock().unwrap() = text.into();
    }

    fn read(&self, path: &Path) -> String {
        if path.ends_with(LAYOUT) {
            return self.layout.lock().unwrap().clone();
        }
        SOURCE.into()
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
                .answers_arc(Arc::new(move |_, path| Ok(read.read(path).into_bytes()))),
            SourceTreeMock::digest
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    Ok(digest(hashed.read(path).as_bytes()))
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
        let read = Some(digest(layout.as_bytes()));
        let mut changed_layouts = BTreeMap::new();
        if self.writers.lock().unwrap().contains(&stylesheet) {
            layout.push(' ');
            changed_layouts.insert(LAYOUT.into(), Some(digest(layout.as_bytes())));
        }
        ViteCss {
            changed_layouts,
            text: SOURCE.into(),
            class_map: BTreeMap::new(),
            named_exports: BTreeMap::new(),
            source_digest: digest(SOURCE.as_bytes()),
            dependencies: BTreeMap::new(),
            imported_by: BTreeMap::new(),
            metadata_inputs: BTreeMap::from([(LAYOUT.into(), read)]),
            metadata_directories: BTreeMap::new(),
            storybook_setups: BTreeMap::new(),
            storybook_links: BTreeMap::new(),
            env_inputs: None,
        }
    }
}

struct Project {
    disk: Disk,
    runtime: Runtime,
    roots: Vec<StylesheetRoot>,
}

impl Project {
    /// A watched project with one root for each list of stylesheets.
    fn new(roots: &[&[&str]], writers: &[&'static str]) -> Self {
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
        let root = |stylesheets: &&[&str]| StylesheetRoot {
            path: stylesheets.join("-"),
            stylesheets: stylesheets.iter().map(|path| (*path).into()).collect(),
            excluded: Default::default(),
            vite_folder: None,
            local_css: false,
            postcss: None,
        };
        Self {
            roots: roots.iter().map(root).collect(),
            disk,
            runtime,
        }
    }

    /// Two builds compile each writer, and the next one compiles nothing.
    fn settle(&mut self) {
        let builds = [(); 3].map(|()| self.build());
        assert_eq!(builds[2], [""; 0]);
    }

    /// Build each root once, and give the stylesheets that the build transformed.
    fn build(&mut self) -> Vec<String> {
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

#[test]
fn stylesheets_that_write_one_layout_file_compile_two_times() {
    for (case, roots) in [
        ("two roots", &[&["one.css"][..], &["two.css"]][..]),
        ("one root", &[&["one.css", "two.css"]]),
        ("a shared one", &[&["one.css", "two.css"], &["two.css"]]),
    ] {
        let mut project = Project::new(roots, &["one.css", "two.css"]);
        let builds = [(); 4].map(|()| project.build());
        let both = vec!["one.css".to_string(), "two.css".into()];
        assert_eq!(builds, [both.clone(), both, vec![], vec![]], "{case}");
    }
}

#[test]
fn stylesheets_keep_their_results_after_a_bundle_writes_the_layout_file() {
    let writers = [MODULE, "one.css", "two.css"];
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &writers);
    let builds = [(); 4].map(|()| project.build());
    assert_eq!(builds[1], writers);
    assert_eq!(builds[2..], [[MODULE], [MODULE]]);
}

#[test]
fn a_stylesheet_that_only_reads_the_layout_file_compiles_after_each_write() {
    let mut project = Project::new(&[&["reader.css"], &["writer.css"]], &["writer.css"]);
    let builds = [(); 4].map(|()| project.build());
    assert_eq!(
        builds,
        [
            vec!["reader.css", "writer.css"],
            vec!["reader.css", "writer.css"],
            vec!["reader.css"],
            vec![]
        ]
    );
}

#[test]
fn a_save_of_the_layout_file_compiles_each_writer_again() {
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &["one.css", "two.css"]);
    for text in ["layout", "saved", "layout"] {
        project.disk.save(text);
        project.settle();
        project.disk.save(&format!("{text} again"));
        assert_eq!(project.build(), ["one.css", "two.css"], "{text}");
        assert!(project.build().is_empty(), "{text}");
    }
}

#[test]
fn a_save_that_restores_an_earlier_write_compiles_the_writers_before_it_again() {
    let writers = ["one.css", "two.css", "three.css"];
    let mut project = Project::new(&[&["one.css"], &["two.css"], &["three.css"]], &writers);
    assert_eq!(project.build(), writers);
    assert_eq!(project.build(), writers);
    // The six writes each add a space, and the fifth one is the last write of `two.css`.
    project.disk.save("layout     ");
    assert_eq!(project.build(), ["one.css", "three.css"]);
    assert_eq!(project.build(), ["two.css"]);
    assert_eq!(project.build(), [""; 0]);
}

#[test]
fn a_root_compiles_again_when_its_reader_read_the_layout_file_before_its_writer() {
    let reader_first = ["reader.css", "writer.css"];
    let writer_first = ["writer.css", "reader.css"];
    for (root, expected) in [(reader_first, &reader_first[..]), (writer_first, &[])] {
        let mut project = Project::new(&[&root], &["writer.css"]);
        assert_eq!(project.build(), root);
        assert_eq!(project.build(), root);
        project.disk.writers.lock().unwrap().clear();
        assert_eq!(project.build(), expected);
        assert_eq!(project.build(), [""; 0]);
    }
}

#[test]
fn a_save_between_two_writes_compiles_the_first_writer_again() {
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &["one.css", "two.css"]);
    project.settle();
    let roots = project.roots.clone();
    project.disk.save("saved");
    project.roots.truncate(1);
    assert_eq!(project.build(), ["one.css"]);
    project.disk.save("saved between");
    project.roots = roots[1..].into();
    assert_eq!(project.build(), ["two.css"]);
    project.roots = roots;
    assert_eq!(project.build(), ["one.css"]);
    assert!(project.build().is_empty());
}
