//! A layout file that a Vite request changes rebuilds one time, and then takes its last state.

use mokly_sidecar::results;
use serde_json::json;

use super::{ChangedLayouts, Digests, LayoutRequest};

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
                    "metadataInputs": inputs
                }]
            }
        }
    }))
    .unwrap()
}

/// The digest of the layout file in the bundle and in its folder graph.
fn settled_bundle(
    layouts: &ChangedLayouts,
    changed: &Digests,
    reused: bool,
    watched: bool,
) -> [Option<String>; 2] {
    let mut result = bundle(changed, reused);
    layouts.settle_bundle(&mut result, watched);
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
        layouts.settle_bundle(&mut result, true);
        let vite = result.compiled.vite.as_ref().unwrap();
        assert_eq!(&vite.changed_layouts, expected, "{changed:?} {reused}");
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
            settled_bundle(&layouts, &changed, false, true),
            both(expected),
            "{changed:?}"
        );
    }
}

#[test]
fn a_side_without_a_watch_takes_the_last_state_at_once() {
    let changed = digests(&[(LAYOUT, Some("last"))]);
    let layouts = ChangedLayouts::default();
    assert_eq!(
        settled_bundle(&layouts, &changed, false, false),
        both(Some("last"))
    );
}

#[test]
fn a_reused_bundle_keeps_the_state_that_its_lookup_read() {
    let changed = digests(&[(LAYOUT, Some("last"))]);
    let layouts = ChangedLayouts::default();
    for reused in [false, true] {
        assert_eq!(
            settled_bundle(&layouts, &changed, reused, true),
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
        let settled = layouts.settled(request.clone(), changed.clone(), true);
        assert_eq!(settled, Digests::new(), "{request:?}");
    }
    for request in first {
        let settled = layouts.settled(request.clone(), changed.clone(), true);
        assert_eq!(settled, changed, "{request:?}");
    }
}
