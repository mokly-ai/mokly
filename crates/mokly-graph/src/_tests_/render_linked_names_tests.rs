//! The names that a template import reaches through a link are render inputs of its module.

use std::collections::BTreeMap;

use mokly_catalogue::render_sources::{JavaScriptGeneration, ResolvedDefinition};

use super::{RenderInputs, RenderKeys};
use crate::key::{NodeKey, NodeKind, key};

const NAMED: &str = "named.mockup.tsx";
const PLAIN: &str = "plain.mockup.tsx";

fn keys(importer: &str, linked: &[(&str, &str)]) -> [NodeKey; 2] {
    let names = linked
        .iter()
        .map(|(name, file)| (String::from(*name), String::from(*file)))
        .collect();
    let generation = JavaScriptGeneration {
        modules: BTreeMap::from([
            (NAMED.into(), vec!["load.ts".into()]),
            (PLAIN.into(), vec!["kit/a.js".into(), "kit/b.js".into()]),
            ("load.ts".into(), vec!["kit/a.js".into(), "kit/b.js".into()]),
            ("kit/a.js".into(), vec![]),
            ("kit/b.js".into(), vec![]),
        ]),
        linked_names: BTreeMap::from([(importer.into(), names)]),
        ..JavaScriptGeneration::default()
    };
    let definition = |module: &str| ResolvedDefinition {
        path: module.into(),
        title: module.into(),
    };
    let bindings = BTreeMap::from(
        [NAMED, PLAIN].map(|module| (format!("{module}#default"), definition(module))),
    );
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
    [built.module(NAMED).clone(), built.module(PLAIN).clone()]
}

#[test]
fn a_name_of_a_template_import_moves_the_keys_of_its_importers_only() {
    let forms: [&[(&str, &str)]; 4] = [
        &[],
        &[("./kit/z.js", "kit/a.js")],
        &[("./kit/y.js", "kit/a.js")],
        &[("./kit/z.js", "kit/b.js")],
    ];
    let keys = forms.map(|linked| keys("load.ts", linked));
    for (index, [named, plain]) in keys.iter().enumerate() {
        assert_eq!(plain, &keys[0][1]);
        assert!(keys[..index].iter().all(|[other, _]| other != named));
    }
}

#[test]
fn a_name_that_moves_to_another_importer_moves_the_key() {
    let linked = [("./kit/z.js", "kit/a.js")];
    let [first, _] = keys("load.ts", &linked);
    let [second, _] = keys(NAMED, &linked);
    assert_ne!(first, second);
}
