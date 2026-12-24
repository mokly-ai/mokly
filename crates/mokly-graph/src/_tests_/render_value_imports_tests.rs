//! The bytes of a stylesheet are a render input only where an import gives its value.

use std::collections::BTreeMap;

use mokly_catalogue::render_sources::{JavaScriptGeneration, ResolvedDefinition};

use super::{RenderInputs, RenderKeys};
use crate::key::{NodeKey, NodeKind, key};

const VALUE: &str = "value.mockup.tsx";
const APPLIED: &str = "applied.mockup.tsx";
const PALETTE: &str = "node_modules/palette/theme.css";

fn keys(bytes: &str, manifest: &str) -> [NodeKey; 2] {
    let generation = JavaScriptGeneration {
        modules: BTreeMap::from([
            (VALUE.into(), vec![]),
            (APPLIED.into(), vec!["card.css".into()]),
            ("card.css".into(), vec![]),
            (PALETTE.into(), vec![]),
        ]),
        value_imports: BTreeMap::from([(VALUE.into(), ["card.css".into(), PALETTE.into()].into())]),
        module_digests: BTreeMap::from([
            (VALUE.into(), Some("value".into())),
            (APPLIED.into(), Some("applied".into())),
            ("card.css".into(), Some(bytes.into())),
            (PALETTE.into(), Some("palette".into())),
        ]),
        resolution_digests: BTreeMap::from([(
            "node_modules/palette/package.json".into(),
            manifest.into(),
        )]),
        ..JavaScriptGeneration::default()
    };
    let bindings = [VALUE, APPLIED]
        .into_iter()
        .map(|module| {
            let definition = ResolvedDefinition {
                path: module.into(),
                title: module.into(),
            };
            (format!("{module}#default"), definition)
        })
        .collect();
    let built = RenderKeys::build(
        &RenderInputs {
            generation: &generation,
            bindings: &bindings,
            renderers: &BTreeMap::new(),
            entries: &BTreeMap::new(),
            storybook_folders: &BTreeMap::new(),
            declarations: &BTreeMap::new(),
        },
        key(NodeKind::RenderInputs, &[b"whole bundle"]),
    );
    [built.module(VALUE).clone(), built.module(APPLIED).clone()]
}

#[test]
fn a_stylesheet_edit_moves_the_key_of_a_value_import_only() {
    let [value, applied] = keys("before", "exports");
    let [edited_value, edited_applied] = keys("after", "exports");
    assert_ne!(value, edited_value);
    assert_eq!(applied, edited_applied);
}

#[test]
fn a_manifest_edit_moves_the_key_of_the_value_import_that_it_resolves() {
    let [value, applied] = keys("before", "exports");
    let [edited_value, edited_applied] = keys("before", "edited exports");
    assert_ne!(value, edited_value);
    assert_eq!(applied, edited_applied);
}
