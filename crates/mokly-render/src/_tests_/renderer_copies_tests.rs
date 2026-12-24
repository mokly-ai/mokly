//! The renderer copy of each part comes from the graph of the setup of the part.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules, StorybookConfig};
use mokly_catalogue::render_sources::{FolderRenderer, JavaScriptFolderGraph};
use mokly_graph::delivery_inputs::RendererCopy;

use crate::graph_names::GraphNames;
use crate::renderer_copies::links;

/// A graph that compiled `renderer`, which it names `named`.
fn graph(folder: &str, renderer: &str, named: &str) -> JavaScriptFolderGraph {
    JavaScriptFolderGraph {
        folder: folder.into(),
        roots: BTreeSet::new(),
        renderers: BTreeMap::from([(renderer.into(), FolderRenderer::Ready)]),
        root_modules: BTreeMap::from([(renderer.into(), named.into())]),
        modules: BTreeMap::new(),
        value_imports: Default::default(),
        module_digests: BTreeMap::new(),
        resolution_digests: BTreeMap::new(),
        class_map_digests: BTreeMap::new(),
        preview_stylesheet_digests: BTreeMap::new(),
        setup_digest: String::new(),
    }
}

fn copy(module: &str, folder: &str) -> Option<RendererCopy> {
    Some(RendererCopy {
        module: module.into(),
        folder: Some(folder.into()),
    })
}

#[test]
fn a_part_takes_the_renderer_copy_of_its_storybook_graph_or_else_of_its_app_setup_graph() {
    let part = |dir: &str, storybook: Option<&str>| PartConfig {
        dir: Some(dir.into()),
        storybook: storybook.map(|folder| StorybookConfig::Folder(folder.into())),
        ..PartConfig::from_flat(&Config::default())
    };
    let config = ResolvedConfig {
        input: Config {
            parts: Some(vec![
                part("web", None),
                part("web", Some("sb")),
                part("site", None),
            ]),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules {
            renderers: ["web/app.tsx", "web/sb.tsx", "site/node_modules/kit/app.tsx"]
                .map(|renderer| Some(renderer.into()))
                .into(),
            ..Default::default()
        },
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    // The default folders `web/.storybook` and `site/.storybook` do not exist, so
    // the first and the last part have the app setups of their base folders.
    // The last graph names a renderer of a selected dependency root.
    let named = "node_modules/.mokly-roots/1/kit/app.tsx";
    let graphs = [
        graph("./web", "web/app.tsx", "web/app.tsx"),
        graph("web/sb", "web/sb.tsx", "web/sb.tsx"),
        graph("./site", "site/node_modules/kit/app.tsx", named),
    ];
    let names = GraphNames {
        previews: &BTreeMap::new(),
        roots: &BTreeMap::new(),
        graphs: &graphs,
    };
    assert_eq!(
        links(&config, &[], &BTreeSet::new(), names).parts,
        [
            copy("web/app.tsx", "./web"),
            copy("web/sb.tsx", "web/sb"),
            copy(named, "./site"),
        ]
    );
}
