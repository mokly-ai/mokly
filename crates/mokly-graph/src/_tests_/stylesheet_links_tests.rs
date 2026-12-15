//! The ordered stylesheet links of documents in two folder graphs.

use std::collections::BTreeMap;

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules, StylesheetRule};
use mokly_css::types::{StylesheetRoot, ViteRouteSetup, ViteStylesheetFolder};
use mokly_model::axes::ColorScheme;

use super::{LinkInput, links};
use crate::delivery_inputs::{DeclaredStylesheets, DeliveryInputs, RendererCopy, RendererLinks};
use crate::key::NodeKey;
use crate::styles::{Matchers, local_roots};
use crate::stylesheet_routes::{ModuleDocument, linked_resource};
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
            postcss: None,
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
fn folder_documents_link_their_own_part_renderer_first_then_story_preview_in_order() {
    let config = ResolvedConfig {
        input: Default::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules {
            renderers: vec![Some(RENDERER.into()), Some(RENDERER.into())],
            ..Default::default()
        },
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let copy = |folder: &str| {
        Some(RendererCopy {
            module: RENDERER.into(),
            folder: Some(folder.into()),
        })
    };
    // The web part comes first, and the ui part's graph delivers the later copy.
    let inputs = DeliveryInputs {
        renderer_links: RendererLinks {
            parts: vec![copy("web/.storybook"), copy("ui/.storybook")],
            react_modules: [("web/home.tsx".into(), 0), ("ui/card.tsx".into(), 1)].into(),
        },
        story_previews: [("ui/card.stories.tsx".into(), "ui/preview.ts".into())].into(),
        entry_modules: [
            ("card".into(), "ui/card.tsx".into()),
            ("home".into(), "web/home.tsx".into()),
        ]
        .into(),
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
                ViteStylesheetFolder::PrefixedRenderer {
                    graph: "ui/.storybook".into(),
                    setup: ViteRouteSetup::Storybook("ui/.storybook".into()),
                },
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
    let web = "../styles/src/renderer.tsx.css";
    let ui = "../styles/ui/dot-storybook/src/renderer.tsx.css";
    let matchers = Matchers::new(&config).unwrap();
    for (part, module, story, components, expected) in [
        (0, "web/home.tsx", false, vec![], vec![web]),
        (
            1,
            "ui/card.tsx",
            false,
            vec![],
            vec![ui, "../styles/ui/card.tsx.css"],
        ),
        (1, "ui/plain.screen.html", false, vec![], vec![ui]),
        (
            0,
            "web/embedded.screen.html",
            false,
            vec!["card".into()],
            vec![web, ui],
        ),
        (
            1,
            "ui/embedded.screen.html",
            false,
            vec!["home".into(), "card".into()],
            vec![ui, web],
        ),
        (
            1,
            "ui/card.stories.tsx",
            true,
            vec!["home".into()],
            vec![
                ui,
                "../styles/ui/preview.ts.css",
                "../styles/ui/card.stories.tsx.css",
            ],
        ),
    ] {
        let route = "card/index.mobile.html";
        let module_links = matchers.routes(&config, &resources).module_links(
            &inputs,
            &ModuleDocument {
                route,
                part,
                module,
                components: &components,
                story,
            },
        );
        assert_eq!(
            links(
                &LinkInput {
                    matchers: &matchers,
                    config: &config,
                    part,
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
            &ModuleDocument {
                route: "plain/index.mobile.html",
                part: 1,
                module: "ui/plain.screen.html",
                components: &[],
                story: false,
            },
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
    let declared = BTreeMap::from([(
        "card".into(),
        DeclaredStylesheets {
            part: 0,
            paths: vec!["ui/card.css".to_owned()],
        },
    )]);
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
