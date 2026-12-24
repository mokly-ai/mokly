//! Opaque registration keys use their owning graph even in another graph.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::render_sources::{
    JavaScriptFolderGraph, JavaScriptGeneration, ResolvedDefinition, StoryRegistration,
};

use crate::key::NodeKey;

use super::{RenderInputs, RenderKeys};

const STORY: &str = "opaque.stories.tsx";
const SCREEN: &str = "screen.mockup.tsx";
const HANDLE: &str = "opaque.stories.tsx#default";

fn graph(name: &str, root: &str, leaf: &str) -> JavaScriptFolderGraph {
    JavaScriptFolderGraph {
        value_imports: BTreeMap::new(),
        folder: name.into(),
        roots: [root.to_owned()].into(),
        renderers: BTreeMap::new(),
        root_modules: BTreeMap::new(),
        modules: [
            (SCREEN.into(), Vec::new()),
            (STORY.into(), vec![leaf.into()]),
            (leaf.into(), Vec::new()),
        ]
        .into(),
        module_digests: [(leaf.into(), Some("original".into()))].into(),
        resolution_digests: BTreeMap::new(),
        class_map_digests: BTreeMap::new(),
        preview_stylesheet_digests: BTreeMap::new(),
        setup_digest: name.into(),
    }
}

fn keys(generation: &JavaScriptGeneration) -> RenderKeys {
    let bindings = BTreeMap::from([
        (
            HANDLE.into(),
            ResolvedDefinition {
                path: "opaque".into(),
                title: "Opaque".into(),
            },
        ),
        (
            format!("{SCREEN}#default"),
            ResolvedDefinition {
                path: "screen".into(),
                title: "Screen".into(),
            },
        ),
    ]);
    RenderKeys::build(
        &RenderInputs {
            generation,
            bindings: &bindings,
            renderers: &BTreeMap::new(),
            entries: &BTreeMap::new(),
            storybook_folders: &BTreeMap::new(),
            declarations: &BTreeMap::new(),
        },
        NodeKey("fallback".into()),
    )
}

#[test]
fn an_opaque_registration_uses_its_owning_folder_graph_in_foreign_keys() {
    let mut generation = JavaScriptGeneration {
        folder_graphs: [
            graph("app", STORY, "app-target.ts"),
            graph("ui", SCREEN, "ui-target.ts"),
        ]
        .into(),
        story_registrations: [StoryRegistration {
            handle: HANDLE.into(),
            identity: "opaque".into(),
            content_slots: true,
            modules: [("app".into(), Vec::new()), ("ui".into(), Vec::new())].into(),
        }]
        .into(),
        ..Default::default()
    };
    let original = keys(&generation);
    assert_ne!(original.module(SCREEN), original.fallback());

    Arc::make_mut(&mut generation.folder_graphs)[1]
        .module_digests
        .insert("ui-target.ts".into(), Some("changed in observer".into()));
    assert_eq!(original.module(SCREEN), keys(&generation).module(SCREEN));

    Arc::make_mut(&mut generation.folder_graphs)[0]
        .module_digests
        .insert("app-target.ts".into(), Some("changed in owner".into()));
    assert_ne!(original.module(SCREEN), keys(&generation).module(SCREEN));
}
