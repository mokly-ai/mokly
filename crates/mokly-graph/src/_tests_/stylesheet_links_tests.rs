//! The ordered stylesheet links of documents in two folder graphs.

use std::collections::BTreeMap;

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules, StylesheetRule};
use mokly_css::types::{StylesheetRoot, ViteStylesheetFolder};
use mokly_model::axes::ColorScheme;

use super::{LinkInput, Matchers, links, local_roots};
use crate::delivery_inputs::{DeliveryInputs, RendererFolders};
use crate::key::NodeKey;
use crate::stylesheet_routes::linked_resource;
use crate::types::ResourcePlan;

const RENDERER: &str = "src/renderer.tsx";

fn resource(path: &str, folder: ViteStylesheetFolder) -> ResourcePlan {
    ResourcePlan {
        root: StylesheetRoot {
            path: path.into(),
            vite_folder: Some(folder),
            stylesheets: Vec::new(),
            excluded: Default::default(),
            local_css: false,
        },
        key: NodeKey(String::new()),
        document_key: NodeKey(String::new()),
        content_type: "text/css".into(),
        asset: None,
    }
}

#[test]
fn encoded_stylesheet_href_resolves_to_its_generated_resource() {
    let renderer = "node_modules/@scope/ui/renderer.js";
    let resources = BTreeMap::from([(
        "styles/node_modules/@scope/ui/renderer.js.css".into(),
        resource(
            renderer,
            ViteStylesheetFolder::Standard(".storybook".into()),
        ),
    )]);
    let linked = linked_resource(
        &resources,
        "plain/index.mobile.html",
        "../styles/node_modules/%40scope/ui/renderer.js.css",
    )
    .unwrap();
    assert_eq!(linked.root.path, renderer);
}

#[test]
fn folder_documents_link_their_renderer_or_story_preview_in_order() {
    let config = ResolvedConfig {
        input: Default::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules {
            renderer: Some(RENDERER.into()),
            ..Default::default()
        },
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let inputs = DeliveryInputs {
        renderer_folders: Some(RendererFolders {
            order: vec!["web/.storybook".into(), "ui/.storybook".into()],
            by_module: [
                ("web/home.tsx".into(), "web/.storybook".into()),
                ("ui/card.tsx".into(), "ui/.storybook".into()),
            ]
            .into(),
        }),
        story_previews: [("ui/card.stories.tsx".into(), "ui/preview.ts".into())].into(),
        entry_modules: [("card".into(), "ui/card.tsx".into())].into(),
        ..Default::default()
    };
    let standard = |folder: &str| ViteStylesheetFolder::Standard(folder.into());
    let resources = BTreeMap::from([
        (
            "styles/src/renderer.tsx.css".into(),
            resource(RENDERER, standard("web/.storybook")),
        ),
        (
            "styles/ui/dot-storybook/src/renderer.tsx.css".into(),
            resource(
                RENDERER,
                ViteStylesheetFolder::PrefixedRenderer("ui/.storybook".into()),
            ),
        ),
        (
            "styles/ui/preview.ts.css".into(),
            resource("ui/preview.ts", standard("ui/.storybook")),
        ),
        (
            "styles/ui/card.stories.tsx.css".into(),
            resource("ui/card.stories.tsx", standard("ui/.storybook")),
        ),
        (
            "styles/ui/card.tsx.css".into(),
            resource("ui/card.tsx", standard("ui/.storybook")),
        ),
    ]);
    let matchers = Matchers::new(&config).unwrap();
    for (module, story, components, expected) in [
        (
            "web/home.tsx",
            false,
            vec![],
            vec!["../styles/src/renderer.tsx.css"],
        ),
        (
            "ui/card.tsx",
            false,
            vec![],
            vec![
                "../styles/ui/dot-storybook/src/renderer.tsx.css",
                "../styles/ui/card.tsx.css",
            ],
        ),
        (
            "ui/plain.screen.html",
            false,
            vec![],
            vec!["../styles/src/renderer.tsx.css"],
        ),
        (
            "ui/card.stories.tsx",
            true,
            vec!["card".into()],
            vec![
                "../styles/ui/preview.ts.css",
                "../styles/ui/card.stories.tsx.css",
            ],
        ),
    ] {
        let route = "card/index.mobile.html";
        let module_links = matchers.routes(&config, &resources).module_links(
            &inputs,
            route,
            module,
            &components,
            story,
        );
        assert_eq!(
            links(
                &LinkInput {
                    matchers: &matchers,
                    config: &config,
                    part: 0,
                    path: "card",
                    route,
                    scheme: ColorScheme::Light,
                    components: &components,
                    inputs: &inputs,
                    resources: &resources,
                },
                &module_links,
            ),
            expected,
            "{module}"
        );
    }

    let no_renderer = Matchers::new(&config).unwrap();
    assert_eq!(
        no_renderer.routes(&config, &BTreeMap::new()).module_links(
            &inputs,
            "plain/index.mobile.html",
            "ui/plain.screen.html",
            &[],
            false
        ),
        Vec::<String>::new(),
    );
}

#[test]
fn part_paths_link_the_stylesheets_of_their_own_base_folder() {
    let part = |dir: &str, stylesheets: &[&str]| PartConfig {
        dir: Some(dir.into()),
        stylesheets: Some(vec![StylesheetRule {
            r#match: "**".into(),
            stylesheets: stylesheets.iter().map(|path| (*path).into()).collect(),
            light_stylesheets: None,
            dark_stylesheets: None,
        }]),
        ..PartConfig::from_flat(&Config::default())
    };
    let config = ResolvedConfig {
        input: Config {
            parts: Some(vec![
                part("site", &["styles.css", "$componentStylesheets"]),
                part("..", &["styles.css"]),
            ]),
            ..Default::default()
        },
        file: "/repo/tools/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let declared = BTreeMap::from([("card".into(), vec!["ui/card.css".to_owned()])]);
    assert_eq!(
        local_roots(&config, &declared)
            .into_keys()
            .collect::<Vec<_>>(),
        ["styles.css", "tools/site/styles.css", "ui/card.css"]
    );
    let local = |path: &str| {
        let mut plan = resource(path, ViteStylesheetFolder::Standard(String::new()));
        plan.root.vite_folder = None;
        plan.root.local_css = true;
        (format!("styles/{path}"), plan)
    };
    let resources =
        BTreeMap::from(["styles.css", "tools/site/styles.css", "ui/card.css"].map(local));
    let inputs = DeliveryInputs {
        component_stylesheets: declared,
        ..Default::default()
    };
    assert_eq!(
        links(
            &LinkInput {
                matchers: &Matchers::new(&config).unwrap(),
                config: &config,
                part: 0,
                path: "card",
                route: "card/index.mobile.html",
                scheme: ColorScheme::Light,
                components: &["card".into()],
                inputs: &inputs,
                resources: &resources,
            },
            &Vec::new(),
        ),
        ["../styles/tools/site/styles.css", "../styles/ui/card.css"]
    );
}
