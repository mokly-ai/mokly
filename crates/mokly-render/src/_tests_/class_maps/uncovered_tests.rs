//! Uncovered CSS Modules still compile individually after the first root pass,
//! each with the PostCSS module of its owner part.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_css::types::{Bundle, StylesheetBundlerMock};
use mokly_sidecar::methods;
use unimock::{MockFn, Unimock, matching};

use crate::graph_names::GraphNames;
use crate::postcss_owners::PostcssOwners;
use crate::render_environment::ClassMaps;
use crate::renderer_copies::RendererRoots;
use crate::stylesheet_class_maps::ClassMapsMock;

/// The names of a generation that selects no preview and has no root module.
const NAMES: GraphNames<'static> = GraphNames {
    previews: &BTreeMap::new(),
    roots: &BTreeMap::new(),
    graphs: &[],
};

#[test]
fn covered_modules_are_skipped_and_only_the_uncovered_module_gets_a_local_root() {
    let covered: ClassMaps = BTreeMap::from([(
        "covered.module.css".into(),
        BTreeMap::from([("covered".into(), "scoped-covered".into())]),
    )]);
    let uncovered: ClassMaps = BTreeMap::from([(
        "orphan.module.css".into(),
        BTreeMap::from([("orphan".into(), "scoped-orphan".into())]),
    )]);
    let expected = covered
        .iter()
        .chain(&uncovered)
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect::<BTreeMap<_, _>>();
    let compiler = Unimock::new((
        ClassMapsMock::class_maps
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, roots, _| {
                assert_eq!(roots.len(), 1);
                assert_eq!(roots[0].path, "entry.ts");
                assert_eq!(roots[0].stylesheets, ["covered.module.css"]);
                Ok(covered.clone())
            })),
        StylesheetBundlerMock::bundle
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, root| {
                assert_eq!(root.path, "orphan.module.css");
                assert_eq!(root.stylesheets, ["orphan.module.css"]);
                assert!(root.local_css);
                assert_eq!(root.excluded, Default::default());
                Ok(bundle(uncovered.clone()))
            })),
    ));
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let modules = BTreeMap::from([
        ("entry.ts".into(), vec!["covered.module.css".into()]),
        ("covered.module.css".into(), vec![]),
        ("orphan.module.css".into(), vec![]),
        ("value.module.css".into(), vec![]),
    ]);
    let values = BTreeMap::from([("entry.ts".into(), ["value.module.css".into()].into())]);
    assert_eq!(
        super::prepare(
            &compiler,
            super::ModuleGraph::new(&modules, &values),
            NAMES,
            &params(vec!["entry.ts".into()]),
            &RendererRoots::default(),
            &BTreeMap::new(),
            &PostcssOwners::new(&config, &[], NAMES),
        )
        .unwrap()
        .maps,
        expected
    );
}

/// Every part links such a file: the part whose setup folder holds it owns it,
/// and the first part owns a file outside every folder, also when that part
/// names no PostCSS module.
#[test]
fn an_uncovered_module_takes_the_postcss_module_of_its_owner_part() {
    for (postcss, path, expected) in [
        (
            [Some("app/postcss.mjs"), Some("ui/postcss.mjs")],
            "ui/forms/field.module.css",
            Some("ui/postcss.mjs"),
        ),
        (
            [None, Some("ui/postcss.mjs")],
            "shared/orphan.module.css",
            None,
        ),
    ] {
        let compiled = Arc::new(Mutex::new(Vec::new()));
        let recorded = compiled.clone();
        let compiler = Unimock::new((
            ClassMapsMock::class_maps
                .some_call(matching!(_, _))
                .returns(Ok(ClassMaps::new())),
            StylesheetBundlerMock::bundle
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, root| {
                    let compiled = (root.path.clone(), root.postcss.clone());
                    recorded.lock().unwrap().push(compiled);
                    Ok(bundle(ClassMaps::new()))
                })),
        ));
        let part = |dir: &str| PartConfig {
            dir: Some(dir.into()),
            roots: None,
            renderer: None,
            postcss: None,
            stylesheets: None,
            storybook: None,
        };
        let config = ResolvedConfig {
            input: Config {
                parts: Some(vec![part("app"), part("ui")]),
                ..Default::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: ResolvedModules {
                postcss_modules: postcss.map(|module| module.map(str::to_owned)).into(),
                ..Default::default()
            },
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        super::prepare(
            &compiler,
            super::ModuleGraph::new(&BTreeMap::from([(path.into(), vec![])]), &BTreeMap::new()),
            NAMES,
            &params(Vec::new()),
            &RendererRoots::default(),
            &BTreeMap::new(),
            &PostcssOwners::new(&config, &[], NAMES),
        )
        .unwrap();
        assert_eq!(
            *compiled.lock().unwrap(),
            [(path.to_owned(), expected.map(str::to_owned))],
            "{path}"
        );
    }
}

/// An esbuild `bundle` request with these entry files.
fn params(entry_files: Vec<String>) -> methods::Bundle {
    methods::Bundle {
        evaluation: None,
        entry_files,
        parts: vec![],
        file_parts: Default::default(),
        stories_files: vec![],
        instance_name_props: None,
        source_root: "/repo".into(),
        configuration_directory: ".".into(),
        repository_roots: vec![],
        module_resolution: Default::default(),
        vite: false,
        vite_inputs: None,
    }
}

/// A compiled stylesheet with only these class maps.
fn bundle(css_modules: ClassMaps) -> Bundle {
    Bundle {
        resolution_files: Default::default(),
        resolution_directories: Default::default(),
        resolution_roots: Default::default(),
        read_evidence: Default::default(),
        route: String::new(),
        css: String::new(),
        assets: Default::default(),
        css_module_named_exports: Default::default(),
        css_modules,
        inputs: Default::default(),
        imported_by: Default::default(),
        repository_aliases: Default::default(),
        delivered: Default::default(),
        dependency_digests: Default::default(),
        plugin_inputs: Default::default(),
        directories: Vec::new(),
    }
}
