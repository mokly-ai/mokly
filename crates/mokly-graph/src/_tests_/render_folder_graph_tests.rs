//! Each folder graph contributes its own inputs to its render keys.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::render_sources::{
    JavaScriptFolderGraph, JavaScriptGeneration, ResolvedDefinition, StoryRegistration,
};

use crate::key::NodeKey;

use super::{RenderInputs, RenderKeys};

const STORY_HANDLE: &str = "badge.stories.tsx#default";

fn folder(folder: &str, root: &str, target: &str, css: &str) -> JavaScriptFolderGraph {
    JavaScriptFolderGraph {
        value_imports: BTreeMap::new(),
        folder: folder.into(),
        roots: [root.to_owned()].into(),
        renderers: BTreeMap::new(),
        root_modules: BTreeMap::new(),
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
    titled_keys(generation, "ui")
}

/// The keys of a catalogue whose definition of `ui.ts` has this path and title.
fn titled_keys(generation: &JavaScriptGeneration, ui: &str) -> RenderKeys {
    let bindings = [
        ("app.ts#default", "app"),
        ("ui.ts#default", ui),
        ("unrelated.ts#default", "unrelated"),
        (STORY_HANDLE, "badge"),
    ]
    .into_iter()
    .map(|(handle, path)| {
        (
            handle.into(),
            ResolvedDefinition {
                path: path.into(),
                title: path.into(),
            },
        )
    })
    .collect();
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
fn folder_render_keys_follow_import_edges_css_bindings_and_story_registrations() {
    let mut app = folder("app/.storybook", "app.ts", "app-target.ts", "app class map");
    app.roots
        .extend(["badge.stories.tsx".into(), "unrelated.ts".into()]);
    app.modules.extend([
        ("badge.stories.tsx".into(), vec!["app-target.ts".into()]),
        ("unrelated.ts".into(), Vec::new()),
    ]);
    let mut generation = JavaScriptGeneration {
        folder_graphs: [
            app,
            folder("ui/.storybook", "ui.ts", "ui-target.ts", "ui class map"),
        ]
        .into(),
        story_registrations: [StoryRegistration {
            handle: STORY_HANDLE.into(),
            identity: "Badge".into(),
            content_slots: true,
            modules: [
                ("app/.storybook".into(), vec!["app-target.ts".into()]),
                ("ui/.storybook".into(), vec!["ui-target.ts".into()]),
            ]
            .into(),
        }]
        .into(),
        ..Default::default()
    };
    let before = keys(&generation);
    for module in ["app.ts", "ui.ts", "unrelated.ts"] {
        assert_ne!(before.module(module), before.fallback(), "{module}");
    }
    let ui = &mut Arc::make_mut(&mut generation.folder_graphs)[1];
    ui.module_digests
        .insert("ui-target.ts".into(), Some("changed".into()));
    let changed_target = keys(&generation);
    assert_eq!(before.module("app.ts"), changed_target.module("app.ts"));
    assert_ne!(before.module("ui.ts"), changed_target.module("ui.ts"));

    Arc::make_mut(&mut generation.folder_graphs)[1]
        .class_map_digests
        .insert("style.module.scss".into(), "changed ui class map".into());
    let changed_css = keys(&generation);
    assert_eq!(before.module("app.ts"), changed_css.module("app.ts"));
    assert_ne!(changed_target.module("ui.ts"), changed_css.module("ui.ts"));

    Arc::make_mut(&mut generation.story_registrations)[0].identity = "OtherBadge".into();
    let changed_story = keys(&generation);
    for consumer in ["app.ts", "ui.ts"] {
        assert_ne!(
            changed_css.module(consumer),
            changed_story.module(consumer),
            "the story registration should change the render key for {consumer}"
        );
    }
    assert_eq!(
        changed_css.module("unrelated.ts"),
        changed_story.module("unrelated.ts"),
        "the story registration should leave the unrelated render key unchanged"
    );
}

#[test]
fn a_linked_entry_module_and_its_re_export_count_in_each_folder_graph() {
    let mut app = folder("app/.storybook", "real/app.ts", "app-target.ts", "map");
    app.roots = ["app.ts".to_owned()].into();
    app.root_modules = [("app.ts".into(), "real/app.ts".into())].into();
    let imports = app.modules.get_mut("real/app.ts").unwrap();
    imports.push("real/ui.ts".into());
    app.modules.insert("real/ui.ts".into(), Vec::new());
    let mut ui = folder("ui/.storybook", "real/ui.ts", "ui-target.ts", "map");
    ui.roots = ["ui.ts".to_owned()].into();
    ui.root_modules = [("ui.ts".into(), "real/ui.ts".into())].into();
    let generation = JavaScriptGeneration {
        folder_graphs: [app, ui].into(),
        ..Default::default()
    };
    let before = titled_keys(&generation, "ui");
    for module in ["app.ts", "ui.ts"] {
        assert_ne!(before.module(module), before.fallback(), "{module}");
    }
    let renamed = titled_keys(&generation, "Renamed");
    for module in ["app.ts", "ui.ts"] {
        assert_ne!(before.module(module), renamed.module(module), "{module}");
    }
}
