use std::collections::BTreeMap;

use mokly_catalogue::render_sources::{
    JavaScriptFolderGraph, JavaScriptGeneration, ResolvedDefinition,
};

use super::{RenderInputs, RenderKeys};
use crate::key::NodeKey;

fn folder(folder: &str, root: &str, target: &str, css: &str) -> JavaScriptFolderGraph {
    JavaScriptFolderGraph {
        folder: folder.into(),
        roots: [root.to_owned()].into(),
        renderer: false,
        modules: [
            (root.into(), vec!["shared.ts".into()]),
            (
                "shared.ts".into(),
                vec![target.into(), "style.module.scss".into()],
            ),
            (target.into(), Vec::new()),
            ("style.module.scss".into(), Vec::new()),
        ]
        .into(),
        module_digests: [(target.into(), Some("original".into()))].into(),
        resolution_digests: BTreeMap::new(),
        class_map_digests: [("style.module.scss".into(), css.into())].into(),
        preview_stylesheet_digests: BTreeMap::new(),
        setup_digest: format!("{folder} setup"),
    }
}

fn keys(generation: &JavaScriptGeneration) -> RenderKeys {
    let bindings = ["app", "ui"]
        .into_iter()
        .map(|entry| {
            (
                format!("{entry}.ts#default"),
                ResolvedDefinition {
                    path: entry.into(),
                    title: entry.into(),
                },
            )
        })
        .collect();
    RenderKeys::build(
        &RenderInputs {
            generation,
            bindings: &bindings,
            renderer: None,
            entries: &BTreeMap::new(),
            storybook_folders: &BTreeMap::new(),
            declarations: &BTreeMap::new(),
        },
        NodeKey("fallback".into()),
    )
}

#[test]
fn folder_render_keys_follow_their_own_shared_import_edges_and_css_bindings() {
    let mut generation = JavaScriptGeneration {
        folder_graphs: [
            folder("app/.storybook", "app.ts", "app-target.ts", "app class map"),
            folder("ui/.storybook", "ui.ts", "ui-target.ts", "ui class map"),
        ]
        .into(),
        ..Default::default()
    };
    let before = keys(&generation);
    assert_ne!(before.module("app.ts"), before.fallback());
    assert_ne!(before.module("ui.ts"), before.fallback());
    let ui = &mut std::sync::Arc::make_mut(&mut generation.folder_graphs)[1];
    ui.module_digests
        .insert("ui-target.ts".into(), Some("changed".into()));
    let changed_target = keys(&generation);
    assert_eq!(before.module("app.ts"), changed_target.module("app.ts"));
    assert_ne!(before.module("ui.ts"), changed_target.module("ui.ts"));

    std::sync::Arc::make_mut(&mut generation.folder_graphs)[1]
        .class_map_digests
        .insert("style.module.scss".into(), "changed ui class map".into());
    let changed_css = keys(&generation);
    assert_eq!(before.module("app.ts"), changed_css.module("app.ts"));
    assert_ne!(changed_target.module("ui.ts"), changed_css.module("ui.ts"));
}
