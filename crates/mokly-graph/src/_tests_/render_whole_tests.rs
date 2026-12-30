//! The whole-bundle key follows the content of one side, not its physical bundle.

use mokly_catalogue::render_sources::ResolvedDefinition;

use super::support::{A, Fixture, RENDERER, STORY};
use crate::key::{NodeKey, NodeKind, key};
use crate::render_inputs::RenderKeys;

fn bundle(folder: &str) -> NodeKey {
    key(NodeKind::RenderInputs, &[folder.as_bytes()])
}

/// A captured head side whose graph does not name the renderer of its entry modules.
fn fixture() -> Fixture {
    let mut fixture = Fixture::new();
    fixture.generation.side = "head".into();
    fixture.generation.program_digest = Some("program@1".into());
    fixture.generation.root_modules.remove(RENDERER);
    fixture
}

fn keys(fixture: &Fixture, folder: &str) -> RenderKeys {
    RenderKeys::build_with_workers(&fixture.inputs(), bundle(folder), fixture.workers.as_ref())
}

#[test]
fn equal_content_in_two_folders_shares_the_whole_bundle_key() {
    let fixture = fixture();
    let (first, second) = (keys(&fixture, "/one"), keys(&fixture, "/two"));
    assert_eq!(first.module(A), first.fallback());
    assert_eq!(first.module(A), second.module(A));
    assert_ne!(first.module(STORY), first.fallback());
    assert_eq!(first.bundle(), &bundle("/one"));
    assert_eq!(second.bundle(), &bundle("/two"));
}

#[test]
fn an_unproved_program_keeps_the_bundle_fingerprint() {
    let mut fixture = fixture();
    fixture.generation.program_digest = None;
    let keys = keys(&fixture, "/one");
    assert_eq!(keys.module(A), &bundle("/one"));
}

#[test]
fn every_input_of_a_side_moves_its_whole_bundle_key() {
    type Edit = (&'static str, fn(&mut Fixture));
    let edits: [Edit; 13] = [
        ("side", |f| f.generation.side = "commit".into()),
        ("program", |f| {
            f.generation.program_digest = Some("program@2".into());
        }),
        ("environment", |f| {
            f.generation.environment = "environment@2".into();
        }),
        ("class maps", |f| {
            f.generation.class_maps_digest = "maps@2".into();
        }),
        ("module", |f| f.digest("lib/other.ts", "other@2")),
        ("new module", |f| {
            f.generation.modules.insert("lib/new.ts".into(), Vec::new());
        }),
        ("class map", |f| {
            let maps = &mut f.generation.class_map_digests;
            maps.insert("styles/card.module.css".into(), "map@2".into());
        }),
        ("resolution file", |f| {
            let files = &mut f.generation.resolution_digests;
            files.insert("outside/tsconfig.json".into(), "tsconfig@2".into());
        }),
        ("preview stylesheet", |f| {
            let sheets = &mut f.generation.preview_stylesheet_digests;
            sheets.insert(".storybook/preview.ts".into(), "sheet@2".into());
        }),
        ("selected preview", |f| {
            let previews = &mut f.generation.storybook_previews;
            previews.insert(".storybook".into(), Some("preview/setup.ts".into()));
        }),
        ("imported asset", |f| {
            f.generation.imported_assets.insert("lib/leaf.ts".into());
        }),
        ("binding", |f| {
            let definition = ResolvedDefinition {
                path: "catalogue/moved".into(),
                title: "Moved".into(),
            };
            f.bindings.insert(format!("{A}#default"), definition);
        }),
        ("renderer", |f| {
            f.renderers.insert(A.into(), "runtime/other.tsx".into());
        }),
    ];
    let before = keys(&fixture(), "/one");
    for (label, edit) in edits {
        let mut fixture = fixture();
        edit(&mut fixture);
        assert_ne!(
            before.module(A),
            keys(&fixture, "/one").module(A),
            "{label}"
        );
    }
}
