//! The configured Storybook folder of a dependency preview decides its owner part, and
//! the repository path of each other preview decides it.

use std::collections::BTreeMap;

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{
    Config, ResolvedConfig, ResolvedModules, ResolvedRoot, RootConfig, StorybookConfig,
};

use crate::graph_names::GraphNames;
use crate::postcss_owners::PostcssOwners;

/// The parts `app` and `vendor`, each with its base folder as its root, its own PostCSS
/// module, and one of these Storybook folders, which resolve from the repository root.
fn config(storybooks: [&str; 2]) -> ResolvedConfig {
    let dirs = ["app", "vendor"];
    let root = |dir: &str| RootConfig {
        dir: dir.into(),
        files: None,
        path: None,
        transparent: None,
    };
    let part = |(dir, storybook): (&str, &str)| PartConfig {
        dir: Some(dir.into()),
        roots: Some(vec![root(".")]),
        renderer: None,
        postcss: None,
        stylesheets: None,
        storybook: Some(StorybookConfig::Folder(format!("../{storybook}"))),
    };
    ResolvedConfig {
        input: Config {
            parts: Some(dirs.into_iter().zip(storybooks).map(part).collect()),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules {
            postcss_modules: dirs.map(|dir| Some(format!("{dir}/postcss.mjs"))).into(),
            ..Default::default()
        },
        authored_inputs: Vec::new(),
        roots: dirs
            .map(|dir| ResolvedRoot {
                input: root("."),
                directory: format!("/repo/{dir}").into(),
                identity: format!("/repo/{dir}").into(),
                storybook: Default::default(),
            })
            .into(),
    }
}

#[test]
fn a_linked_preview_takes_the_postcss_module_of_the_part_that_holds_it() {
    let theme = "vendor/node_modules/theme/.storybook";
    for (storybooks, module, expected, case) in [
        (
            [theme, theme],
            "node_modules/.mokly-roots/1/theme/.storybook/preview.tsx",
            "vendor/postcss.mjs",
            "a preview with a logical name under a selected dependency root",
        ),
        (
            ["app/.storybook", "vendor/.storybook"],
            "vendor/.storybook/preview.tsx",
            "vendor/postcss.mjs",
            "a preview of the repository that the folder of an earlier part links",
        ),
    ] {
        let previews =
            BTreeMap::from(storybooks.map(|folder| (folder.into(), Some(module.into()))));
        let config = config(storybooks);
        let owners = PostcssOwners::new(
            &config,
            &[],
            GraphNames {
                previews: &previews,
                roots: &BTreeMap::new(),
                graphs: &[],
            },
        );
        assert_eq!(owners.root(module).as_deref(), Some(expected), "{case}");
    }
}
