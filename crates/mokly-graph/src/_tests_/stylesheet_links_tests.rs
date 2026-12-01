//! The ordered stylesheet links of documents in two folder graphs.

use std::collections::BTreeMap;

use mokly_catalogue::config_types::{ResolvedConfig, ResolvedModules};
use mokly_css::types::{StylesheetRoot, ViteStylesheetFolder};
use mokly_model::axes::ColorScheme;

use super::{LinkInput, Matchers, links};
use crate::delivery_inputs::DeliveryInputs;
use crate::key::NodeKey;
use crate::types::ResourcePlan;

const RENDERER: &str = "src/renderer.tsx";

fn resource(path: &str, folder: &str) -> ResourcePlan {
    ResourcePlan {
        root: StylesheetRoot {
            path: path.into(),
            vite_folder: Some(ViteStylesheetFolder::Standard(folder.into())),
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
        renderer_folders: Some(
            [
                ("web/home.tsx".into(), "web/.storybook".into()),
                ("ui/card.tsx".into(), "ui/.storybook".into()),
            ]
            .into(),
        ),
        story_previews: [("ui/card.stories.tsx".into(), "ui/preview.ts".into())].into(),
        ..Default::default()
    };
    let resources = BTreeMap::from([
        (
            "styles/src/renderer.tsx.css".into(),
            resource(RENDERER, "web/.storybook"),
        ),
        (
            "styles/ui/dot-storybook/src/renderer.tsx.css".into(),
            resource(RENDERER, "ui/.storybook"),
        ),
        (
            "styles/ui/preview.ts.css".into(),
            resource("ui/preview.ts", "ui/.storybook"),
        ),
        (
            "styles/ui/card.stories.tsx.css".into(),
            resource("ui/card.stories.tsx", "ui/.storybook"),
        ),
        (
            "styles/ui/card.tsx.css".into(),
            resource("ui/card.tsx", "ui/.storybook"),
        ),
    ]);
    let matchers = Matchers::new(&config).unwrap();
    for (module, expected) in [
        ("web/home.tsx", vec!["../styles/src/renderer.tsx.css"]),
        (
            "ui/card.tsx",
            vec![
                "../styles/ui/dot-storybook/src/renderer.tsx.css",
                "../styles/ui/card.tsx.css",
            ],
        ),
        (
            "ui/card.stories.tsx",
            vec![
                "../styles/ui/preview.ts.css",
                "../styles/ui/card.stories.tsx.css",
            ],
        ),
    ] {
        assert_eq!(
            links(&LinkInput {
                matchers: &matchers,
                config: &config,
                path: "card",
                route: "card/index.mobile.html",
                scheme: ColorScheme::Light,
                components: &[],
                inputs: &inputs,
                resources: &resources,
                module,
            })
            .unwrap(),
            expected,
            "{module}"
        );
    }
}
