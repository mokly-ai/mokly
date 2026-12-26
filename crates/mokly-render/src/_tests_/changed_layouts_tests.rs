//! A layout file that a Vite request changes rebuilds one time, and then takes its last state.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_sidecar::error::{Error, RemoteCode, RequestCode};
use mokly_sidecar::results;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::error::RenderError;
use crate::runtime::Runtime;

use super::{
    ChangedLayouts, Digests, ExpectedWrites, LayoutRequest, settle_bundle, settle_failure, settled,
};

const LAYOUT: &str = "packages/local/layout.json";

fn digests(entries: &[(&str, Option<&str>)]) -> Digests {
    let entry = |(path, digest): &(&str, Option<&str>)| ((*path).into(), digest.map(Into::into));
    entries.iter().map(entry).collect()
}

fn stylesheet(path: &str) -> LayoutRequest {
    LayoutRequest::Stylesheet {
        owner: None,
        path: path.into(),
    }
}

/// A bundle of one graph, and of a folder graph with the same inputs, that found the layout file
/// as `read`.
fn bundle(changed: &Digests, reused: bool) -> results::Bundle {
    let inputs = json!({ LAYOUT: "read", "package.json": "manifest" });
    serde_json::from_value(json!({
        "generation": "fixture",
        "epoch": 1,
        "reused": reused,
        "modules": [],
        "compiled": {
            "toolchain": "fixture",
            "reuseEvidence": { "complete": false, "durable": false, "inputs": {} },
            "identity": "fixture",
            "code": "",
            "runtimeKey": "fixture",
            "dependencyRoots": [],
            "cssModules": [],
            "sources": {},
            "peers": {},
            "inputs": {},
            "metadataInputs": inputs,
            "inputDirectories": {},
            "metadataDirectories": {},
            "vite": {
                "version": "8.0.0",
                "entry": "entry",
                "modules": [],
                "changedLayouts": changed,
                "folderGraphs": [{
                    "folder": "./",
                    "roots": [],
                    "renderers": {},
                    "rootModules": {},
                    "fetches": [],
                    "declaredExports": {},
                    "moduleGraph": [],
                    "setupDigest": "setup",
                    "metadataInputs": inputs,
                    "changedLayouts": changed.keys().collect::<Vec<_>>()
                }]
            }
        }
    }))
    .unwrap()
}

/// The digest of the layout file in the bundle and in its folder graph.
fn settled_bundle(
    layouts: Option<&ChangedLayouts>,
    changed: &Digests,
    reused: bool,
) -> [Option<String>; 2] {
    let mut result = bundle(changed, reused);
    settle_bundle(layouts, &mut result);
    let compiled = &result.compiled;
    let graph = &compiled.vite.as_ref().unwrap().folder_graphs[0];
    [&compiled.metadata_inputs, &graph.metadata_inputs].map(|inputs| {
        assert_eq!(inputs["package.json"].as_deref(), Some("manifest"));
        inputs[LAYOUT].clone()
    })
}

#[test]
fn a_bundle_result_keeps_only_the_changed_files_that_start_a_rebuild() {
    let layouts = ChangedLayouts::default();
    let first = digests(&[(LAYOUT, Some("first"))]);
    let second = digests(&[(LAYOUT, Some("second")), ("other.json", Some("other"))]);
    for (changed, reused, expected) in [
        (&first, false, &first),
        (&second, false, &digests(&[("other.json", Some("other"))])),
        (&second, true, &Digests::new()),
    ] {
        let mut result = bundle(changed, reused);
        settle_bundle(Some(&layouts), &mut result);
        let vite = result.compiled.vite.as_ref().unwrap();
        assert_eq!(&vite.changed_layouts, expected, "{changed:?} {reused}");
    }
}

#[test]
fn a_graph_that_read_the_file_as_another_input_keeps_its_digest_and_starts_a_rebuild() {
    let layouts = ChangedLayouts::default();
    let changed = digests(&[(LAYOUT, Some("last"))]);
    for _ in 0..2 {
        let mut result = bundle(&changed, false);
        let vite = Arc::make_mut(&mut result.compiled).vite.as_mut().unwrap();
        let mut plugin = vite.folder_graphs[0].clone();
        plugin.changed_layouts.clear();
        vite.folder_graphs.push(plugin);
        settle_bundle(Some(&layouts), &mut result);
        let vite = result.compiled.vite.as_ref().unwrap();
        assert_eq!(
            vite.folder_graphs[1].metadata_inputs[LAYOUT].as_deref(),
            Some("read")
        );
        assert_eq!(
            result.compiled.metadata_inputs[LAYOUT].as_deref(),
            Some("read")
        );
        assert_eq!(vite.changed_layouts, changed);
    }
}

fn both(digest: Option<&str>) -> [Option<String>; 2] {
    [digest.map(Into::into), digest.map(Into::into)]
}

#[test]
fn a_file_takes_its_last_state_only_when_the_last_request_also_changed_it() {
    let layouts = ChangedLayouts::default();
    for (changed, expected) in [
        (digests(&[(LAYOUT, Some("first"))]), Some("read")),
        (digests(&[(LAYOUT, Some("second"))]), Some("second")),
        (digests(&[(LAYOUT, None)]), None),
        (digests(&[("other.json", Some("other"))]), Some("read")),
        (digests(&[(LAYOUT, Some("third"))]), Some("read")),
        (digests(&[(LAYOUT, Some("fourth"))]), Some("fourth")),
        (digests(&[]), Some("read")),
        (digests(&[(LAYOUT, Some("fifth"))]), Some("read")),
    ] {
        assert_eq!(
            settled_bundle(Some(&layouts), &changed, false),
            both(expected),
            "{changed:?}"
        );
    }
}

#[test]
fn a_side_without_rebuilds_takes_the_last_state_at_once() {
    let changed = digests(&[(LAYOUT, Some("last"))]);
    assert_eq!(settled_bundle(None, &changed, false), both(Some("last")));
}

#[test]
fn a_reused_bundle_keeps_the_state_that_its_lookup_read() {
    let changed = digests(&[(LAYOUT, Some("last"))]);
    let layouts = ChangedLayouts::default();
    for reused in [false, true] {
        assert_eq!(
            settled_bundle(Some(&layouts), &changed, reused),
            both(Some("read"))
        );
    }
}

#[test]
fn each_stylesheet_and_the_bundle_keep_their_own_changed_files() {
    let changed = digests(&[(LAYOUT, Some("last"))]);
    let layouts = ChangedLayouts::default();
    let first = [
        LayoutRequest::Bundle,
        stylesheet("one.css"),
        stylesheet("two.css"),
    ];
    for request in &first {
        let digests = settled(Some(&layouts), request.clone(), &changed);
        assert_eq!(digests, Digests::new(), "{request:?}");
    }
    for request in first {
        let digests = settled(Some(&layouts), request.clone(), &changed);
        assert_eq!(digests, changed, "{request:?}");
    }
}

fn writes(files: &[&str], states: &Digests) -> ExpectedWrites {
    ExpectedWrites {
        files: files.iter().map(|file| (*file).into()).collect(),
        states: states.clone(),
    }
}

#[test]
fn a_request_expects_its_last_writes_and_each_repeated_write_with_its_state() {
    let layouts = ChangedLayouts::default();
    let (one, two) = (stylesheet("one.css"), stylesheet("two.css"));
    let [first, second, third] =
        ["first", "second", "third"].map(|state| digests(&[(LAYOUT, Some(state))]));
    let none = Digests::new();
    for (changed, own, other) in [
        (&first, writes(&[LAYOUT], &none), writes(&[], &none)),
        (
            &second,
            writes(&[LAYOUT], &second),
            writes(&[LAYOUT], &second),
        ),
        (&third, writes(&[LAYOUT], &third), writes(&[LAYOUT], &third)),
        (&none, writes(&[], &none), writes(&[], &none)),
        (&first, writes(&[LAYOUT], &none), writes(&[], &none)),
    ] {
        settled(Some(&layouts), one.clone(), changed);
        assert_eq!(layouts.expected(&one), own, "{changed:?}");
        assert_eq!(layouts.expected(&two), other, "{changed:?}");
    }
}

#[test]
fn a_reused_bundle_keeps_the_writes_that_the_last_compile_made() {
    let layouts = ChangedLayouts::default();
    settled_bundle(Some(&layouts), &digests(&[(LAYOUT, Some("last"))]), false);
    settled_bundle(Some(&layouts), &Digests::new(), true);
    let expected = layouts.expected(&LayoutRequest::Bundle);
    assert_eq!(expected.files, [LAYOUT]);
}

#[test]
fn a_failed_request_marks_only_a_repeated_write_as_expected() {
    let answer = || {
        let sources = Unimock::new(SourceTreeMock::project.each_call(matching!(_)).answers(
            &|_, path| {
                Ok(Some(Node {
                    identity: Path::new("/real").join(path.strip_prefix("/repo").unwrap_or(path)),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            },
        ));
        Arc::new(sources.no_verify_in_drop())
    };
    let state = FileStatesMock::state
        .each_call(matching!(_))
        .answers(&|_, _| Ok(Some(FileState::new("1:1", 4, 100))));
    let states = Unimock::new(state).no_verify_in_drop();
    let states = Arc::new(ReadStates::new(Arc::new(states)));
    let mut runtime = Runtime::new(
        answer(),
        answer(),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        "test".into(),
        None,
    )
    .with_layout_rebuilds();
    runtime.read_states = Some(states.clone());
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: vec![],
        roots: vec![],
    };
    let side = runtime.side(&config);
    for repeated in [false, true] {
        let error = RenderError::Sidecar {
            source: Error::Remote {
                code: RemoteCode::Request(RequestCode::BundleFailed),
                message: "broken".into(),
                lookups: None,
                changed_layouts: digests(&[(LAYOUT, Some("last"))]),
            },
        };
        let root = &config.repo_root;
        settle_failure(&runtime, LayoutRequest::Bundle, &error, &side, root);
        for folder in ["/repo", "/real"] {
            let file = Path::new(folder).join(LAYOUT);
            assert_eq!(states.expected(&file), repeated, "{file:?}");
        }
    }
}
