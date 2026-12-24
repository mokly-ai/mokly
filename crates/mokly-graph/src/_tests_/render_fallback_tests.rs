use std::collections::BTreeMap;

use mokly_catalogue::render_sources::{
    JavaScriptGeneration, RenderMethod, RenderSource, ResolvedDefinition,
};

use super::{RenderInputs, RenderKeys};
use crate::key::{NodeKey, NodeKind, key};

const SCREEN: &str = "specs/screen.mockup.tsx";
const STORIES: &str = "specs/label.stories.tsx";
/// The preview's name when the module graph names it.
const NAMED: &str = ".storybook/preview.tsx";
/// The real path that the module graph names for a preview in a linked `.storybook`.
const LINKED: &str = "storybook/preview.tsx";

fn fallback() -> NodeKey {
    key(NodeKind::RenderInputs, &[b"whole bundle"])
}

/// A screen, a stories file, a renderer, and the module graph's name of the preview.
fn keys(renderer: &str, preview: &str, named: bool, resolution: &[(&str, &str)]) -> RenderKeys {
    let generation = JavaScriptGeneration {
        modules: [SCREEN, STORIES, "renderer.tsx", preview]
            .into_iter()
            .map(|path| (path.to_owned(), Vec::new()))
            .collect(),
        root_modules: BTreeMap::from([("renderer.tsx".into(), "renderer.tsx".into())]),
        storybook_previews: BTreeMap::from([(
            ".storybook".into(),
            named.then(|| preview.to_owned()),
        )]),
        resolution_digests: resolution
            .iter()
            .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
            .collect(),
        ..JavaScriptGeneration::default()
    };
    let bindings = [SCREEN, STORIES]
        .into_iter()
        .map(|module| {
            (
                format!("{module}#default"),
                ResolvedDefinition {
                    path: module.into(),
                    title: module.into(),
                },
            )
        })
        .collect();
    let entries = BTreeMap::from([(
        "label".to_owned(),
        RenderSource {
            handle: format!("{STORIES}#default"),
            method: RenderMethod::Story,
            ..RenderSource::default()
        },
    )]);
    RenderKeys::build(
        &RenderInputs {
            generation: &generation,
            bindings: &bindings,
            renderers: &BTreeMap::from([(SCREEN.into(), renderer.into())]),
            entries: &entries,
            storybook_folders: &BTreeMap::from([(STORIES.into(), ".storybook".into())]),
            declarations: &BTreeMap::new(),
        },
        fallback(),
    )
}

#[test]
fn a_renderer_that_the_graph_does_not_name_gives_non_story_modules_the_fallback() {
    let named = keys("renderer.tsx", NAMED, true, &[]);
    assert_ne!(named.module(SCREEN), &fallback());
    let unnamed = keys("app/../renderer.tsx", NAMED, true, &[]);
    assert_eq!(unnamed.module(SCREEN), &fallback());
    assert_ne!(unnamed.module(STORIES), &fallback());
    assert_eq!(unnamed.module(STORIES), named.module(STORIES));
}

#[test]
fn a_preview_that_the_graph_does_not_name_gives_stories_the_fallback() {
    let named = keys("renderer.tsx", NAMED, true, &[]);
    assert_ne!(named.module(STORIES), &fallback());
    let unnamed = keys("renderer.tsx", LINKED, false, &[(NAMED, "preview")]);
    assert_eq!(unnamed.module(STORIES), &fallback());
    assert_ne!(unnamed.module(SCREEN), &fallback());
}

#[test]
fn an_edit_to_a_preview_that_the_graph_does_not_name_keeps_the_other_keys() {
    let before = keys("renderer.tsx", LINKED, false, &[(NAMED, "one")]);
    let after = keys("renderer.tsx", LINKED, false, &[(NAMED, "two")]);
    assert_eq!(before.module(SCREEN), after.module(SCREEN));
    assert_eq!(after.module(STORIES), &fallback());
}
