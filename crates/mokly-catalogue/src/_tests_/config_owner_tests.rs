//! The owner part of a linked file follows its linking parts, then the deepest root,
//! then the deepest setup folder, then the first linking part.

use std::collections::BTreeSet;

use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig, StorybookConfig};

fn root(dir: &str) -> RootConfig {
    RootConfig {
        dir: dir.into(),
        files: None,
        path: None,
        transparent: None,
    }
}

fn part(dir: &str, storybook: Option<&str>) -> PartConfig {
    PartConfig {
        dir: Some(dir.into()),
        roots: Some(vec![root("specs")]),
        renderer: None,
        postcss: None,
        stylesheets: None,
        storybook: storybook.map(|folder| StorybookConfig::Folder(folder.into())),
    }
}

/// Four parts, each with the root `specs`: `web` with its own Storybook folder,
/// `web/admin` without one, `docs`, which names the Storybook folder of `web`, and
/// `web/specs/deep`, whose base folder lies in the root of `web`.
fn config() -> ResolvedConfig {
    let parts = [
        ("web", Some(".storybook")),
        ("web/admin", None),
        ("docs", Some("../web/.storybook")),
        ("web/specs/deep", None),
    ];
    ResolvedConfig {
        input: Config {
            parts: Some(
                parts
                    .iter()
                    .map(|(dir, storybook)| part(dir, *storybook))
                    .collect(),
            ),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: parts
            .iter()
            .map(|(dir, _)| ResolvedRoot {
                input: root("specs"),
                directory: format!("/repo/{dir}/specs").into(),
                identity: format!("/repo/{dir}/specs").into(),
                storybook: Default::default(),
            })
            .collect(),
    }
}

#[test]
fn the_owner_part_takes_the_linking_parts_then_the_deepest_root_and_setup_folder() {
    let config = config();
    for (path, linking, expected, case) in [
        (
            "web/specs/theme.css",
            &[1][..],
            Some(1),
            "the one linking part, also in a root of another part",
        ),
        (
            "docs/specs/theme.css",
            &[0, 1],
            Some(0),
            "no root of a part that does not link the file",
        ),
        (
            "web/specs/deep/theme.css",
            &[0, 3],
            Some(0),
            "the deepest root before a deeper setup folder",
        ),
        (
            "web/admin/theme.css",
            &[0, 1],
            Some(1),
            "the deepest setup folder when no root holds the file",
        ),
        (
            "web/theme.css",
            &[0, 2],
            Some(0),
            "the first part of a tie at one setup folder",
        ),
        (
            "assets/theme.css",
            &[1, 3],
            Some(1),
            "the first linking part when no folder holds the file",
        ),
        ("web/theme.css", &[], None, "no linking part"),
    ] {
        let linking = linking.iter().copied().collect::<BTreeSet<_>>();
        assert_eq!(config.owner_part(path, &linking), expected, "{case}");
    }
}
