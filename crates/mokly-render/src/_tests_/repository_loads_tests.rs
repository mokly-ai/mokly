//! A repository file behind an installed module enters the record of that module in each graph.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::render_sources::JavaScriptFolderGraph;
use mokly_compare::cache_types::Lease;
use mokly_compare::dependency_types::{Resolved, Tier};
use mokly_html::fragment::{FragmentRenderer, FragmentRequest, RenderKind};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::runtime_diagnostic::RuntimeCode;
use mokly_sidecar::error::{Error, RemoteCode, RequestCode};
use mokly_sidecar::pool::PoolMock;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{Clause, MockFn, Unimock, matching};

use super::{authored, include, observe};
use crate::dependency_usage::DependencyUsageMock;
use crate::fragments::Fragments;
use crate::side::BaseSide;
use crate::sources::SideTree;

const INSTALLED: &str = "node_modules/kit/index.js";
const LOADED: &str = "packages/ws/index.js";

/// A file of the working tree that a base loads, by its private name.
const WORKING: &str = "node_modules/.mokly-roots/linked/0/packages/ws/dist/index.js";
const DISK: &str = "/repository/packages/ws/dist/index.js";

/// The tree of a head that reads no file.
pub(crate) fn head_tree() -> SideTree {
    SideTree {
        _base: None,
        sources: Arc::new(Unimock::new(())),
        dependencies: Arc::new(Unimock::new(())),
        usage: Arc::new(Unimock::new(())),
        aliases: BTreeMap::new(),
        root: "/repository".into(),
        dependency_roots: vec!["/repository/node_modules".into()],
        repository_roots: vec!["/repository".into()],
        pinned: false,
    }
}

fn graph(folder: &str, modules: &[(&str, &[&str])]) -> JavaScriptFolderGraph {
    JavaScriptFolderGraph {
        folder: folder.into(),
        roots: BTreeSet::new(),
        renderers: BTreeMap::new(),
        root_modules: BTreeMap::new(),
        modules: modules
            .iter()
            .map(|(path, imports)| {
                let imports = imports.iter().map(|path| (*path).into()).collect();
                ((*path).into(), imports)
            })
            .collect(),
        value_imports: BTreeMap::new(),
        module_digests: BTreeMap::new(),
        resolution_digests: BTreeMap::new(),
        class_map_digests: BTreeMap::new(),
        preview_stylesheet_digests: BTreeMap::new(),
        setup_digest: String::new(),
    }
}

#[test]
fn a_loaded_file_joins_the_values_of_its_installed_module_and_keeps_a_compiled_record() {
    let loads = BTreeMap::from([(
        INSTALLED.into(),
        BTreeMap::from([(LOADED.into(), "loaded".into())]),
    )]);
    let mut values = BTreeMap::from([(INSTALLED.into(), BTreeSet::from(["a.css".into()]))]);
    let mut digests = BTreeMap::from([(LOADED.into(), Some("compiled".into()))]);
    let mut folders = [
        graph("web", &[(INSTALLED, &[])]),
        graph("site", &[("site/page.js", &[])]),
    ];

    include(&loads, &mut values, &mut digests, &mut folders);

    assert_eq!(
        values[INSTALLED],
        BTreeSet::from(["a.css".into(), LOADED.into()])
    );
    assert_eq!(digests[LOADED].as_deref(), Some("compiled"));
    let [web, site] = &folders;
    assert!(web.modules[INSTALLED].is_empty());
    assert_eq!(
        web.value_imports[INSTALLED],
        BTreeSet::from([LOADED.into()])
    );
    assert_eq!(web.module_digests[LOADED].as_deref(), Some("loaded"));
    assert!(site.value_imports.is_empty() && site.module_digests.is_empty());
}

#[test]
fn only_a_file_of_the_source_tree_is_an_authored_load() {
    let root = Path::new("/repository");
    let tree = Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path: &Path| {
                let kind = if path.ends_with(LOADED) {
                    FileKind::File
                } else if path.ends_with("packages/ws") {
                    FileKind::Directory
                } else {
                    return Ok(None);
                };
                Ok(Some(Node {
                    identity: path.into(),
                    kind,
                    lexical_kind: kind,
                }))
            })
            .at_least_times(1),
    );
    let files = |names: &[&str]| {
        let files = names.iter().map(|name| ((*name).into(), "digest".into()));
        files.collect::<BTreeMap<String, String>>()
    };
    let loads = BTreeMap::from([
        (
            INSTALLED.into(),
            files(&[LOADED, "packages/ws", "packages/ws/made.json"]),
        ),
        ("node_modules/other/index.js".into(), files(&["made.json"])),
    ]);

    let kept = authored(&loads, &tree, root).unwrap();

    assert_eq!(kept, BTreeMap::from([(INSTALLED.into(), files(&[LOADED]))]));
}

/// The tree of a base that loads the file `DISK` of the working tree.
fn base_tree(dependencies: Unimock) -> SideTree {
    SideTree {
        _base: Some(Arc::new(BaseSide {
            working_root: "/repository".into(),
            sources: Arc::new(Lease {
                directory: "/base".into(),
                guard: Box::new(Unimock::new(())),
            }),
            dependencies: Resolved {
                tier: Tier::Working,
                node_modules: "/repository/node_modules".into(),
                module_resolution: Default::default(),
                warning: None,
                lease: None,
                repository_roots: vec!["/repository".into()],
            },
            cache_namespace: None,
            identity: "base".into(),
        })),
        dependencies: Arc::new(dependencies),
        usage: Arc::new(Unimock::new(
            DependencyUsageMock::linked_read
                .next_call(matching!((path, _) if *path == Path::new(DISK)))
                .returns(()),
        )),
        pinned: true,
        ..head_tree()
    }
}

fn observed() -> impl Clause {
    SourceTreeMock::observe_inputs
        .next_call(matching!((path, reads) if *path == Path::new(DISK)
            && **reads == BTreeSet::from([ReadBaseline::Late("bytes".into())])))
        .returns(Ok(()))
}

#[test]
fn a_base_keeps_and_observes_the_working_file_that_it_loads() {
    let node = Node {
        identity: DISK.into(),
        kind: FileKind::File,
        lexical_kind: FileKind::File,
    };
    let tree = base_tree(Unimock::new((
        SourceTreeMock::project
            .next_call(matching!((path) if *path == Path::new(DISK)))
            .returns(Ok(Some(node))),
        observed(),
    )));
    let files = BTreeMap::from([(WORKING.into(), "bytes".into())]);
    let loads = BTreeMap::from([(INSTALLED.into(), files.clone())]);

    assert_eq!(authored(&loads, &tree, &tree.root).unwrap(), loads);
    observe(&files, &tree).unwrap();
    // A file of the side itself is already an input of its tree, and a head has no such name.
    observe(&BTreeMap::from([(LOADED.into(), "bytes".into())]), &tree).unwrap();
    observe(&files, &head_tree()).unwrap();
}

#[test]
fn a_failed_base_render_observes_its_working_files_and_keeps_its_loads() {
    let loads = BTreeMap::from([
        (WORKING.into(), "bytes".into()),
        (LOADED.into(), String::new()),
    ]);
    let source = || Error::Remote {
        code: RemoteCode::Request(RequestCode::RenderFailed),
        message: "broken".into(),
        lookups: None,
        changed_layouts: Default::default(),
        repository_loads: loads.clone(),
    };
    let fragments = Fragments {
        _lease: None,
        pool: Arc::new(Unimock::new(
            PoolMock::request
                .next_call(matching!(_))
                .returns(Err(source())),
        )),
        generation: "base".into(),
        source_root: "/base".into(),
        tree: Arc::new(base_tree(Unimock::new(observed()))),
    };
    let error = fragments
        .render(&FragmentRequest {
            handle: "page.ts#page".into(),
            entry_path: "page".into(),
            entry_title: "Page".into(),
            kind: RenderKind::Page,
            props: Default::default(),
            viewport: Viewport::Desktop,
            color_scheme: ColorScheme::Light,
            ignore_enabled: true,
            slots: Default::default(),
            saved_slots: Default::default(),
            instance_edits: Default::default(),
        })
        .unwrap_err();
    assert_eq!(
        error.runtime_diagnostic().unwrap().code,
        RuntimeCode::Render
    );
    assert_eq!(error.repository_loads(), loads);
}
