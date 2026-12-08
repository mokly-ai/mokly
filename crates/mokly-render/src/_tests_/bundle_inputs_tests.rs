//! Bundle settings use resolved renderer and Storybook paths.

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{
    Config, ResolvedConfig, ResolvedModules, ResolvedRoot, RootConfig, StorybookConfig,
    StylesheetRule,
};
use mokly_catalogue::discovery::{SourceFile, SourceKind};
use mokly_catalogue::storybook_roots::{self, StorybookReaderMock, StorybookStories};
use mokly_sidecar::bundle_params::BundlePart;
use mokly_sidecar::methods::ModuleResolution;
use serde_json::{json, to_value};
use unimock::{MockFn, Unimock, matching};

use crate::bundle_inputs::{cache_key, params};
use crate::side::SideInputs;

fn side() -> SideInputs {
    SideInputs {
        source_root: "/repo".into(),
        repository_roots: vec!["/repo".into()],
        module_resolution: ModuleResolution::default(),
        configuration_directory: String::new(),
        context: "head".into(),
        dependency_aliases: Default::default(),
        vite_inputs: None,
        dependency_roots: Vec::new(),
    }
}

#[test]
fn the_bundle_request_uses_the_resolved_renderer_identity() {
    for (file, renderer, expected, folder, dir) in [
        (
            "/repo/app/mokly.config.json",
            "../renderer.tsx",
            "renderer.tsx",
            "app/.storybook",
            "app",
        ),
        (
            "/repo/mokly.config.json",
            "app/../renderer.tsx",
            "renderer.tsx",
            ".storybook",
            "",
        ),
        (
            "/repo/mokly.config.json",
            "lib/./renderer.tsx",
            "lib/renderer.tsx",
            ".storybook",
            "",
        ),
        (
            "/repo/mokly.config.json",
            "lib//renderer.tsx",
            "lib/renderer.tsx",
            ".storybook",
            "",
        ),
    ] {
        let config = ResolvedConfig {
            input: Config {
                renderer: Some(renderer.into()),
                ..Default::default()
            },
            file: file.into(),
            repo_root: "/repo".into(),
            modules: ResolvedModules {
                renderers: vec![Some(expected.into())],
                ..Default::default()
            },
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        assert_eq!(
            params(&config, &[], &side()).parts,
            [BundlePart {
                renderer: Some(expected.into()),
                storybook: Some(folder.into()),
                dir: dir.into(),
            }],
            "{renderer}"
        );
    }
}

#[test]
fn the_bundle_request_names_the_base_folder_and_storybook_folder_of_each_part() {
    let config = ResolvedConfig {
        input: Config {
            parts: Some(vec![
                PartConfig {
                    dir: Some("first".into()),
                    ..PartConfig::from_flat(&Config::default())
                },
                PartConfig {
                    dir: Some("second".into()),
                    storybook: Some(StorybookConfig::Folder("../shared/.storybook".into())),
                    ..PartConfig::from_flat(&Config::default())
                },
            ]),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules {
            renderers: vec![Some("first/renderer.tsx".into()), None],
            ..Default::default()
        },
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    assert_eq!(
        params(&config, &[], &side()).parts,
        [
            BundlePart {
                renderer: Some("first/renderer.tsx".into()),
                storybook: Some("first/.storybook".into()),
                dir: "first".into(),
            },
            BundlePart {
                renderer: None,
                storybook: Some("shared/.storybook".into()),
                dir: "second".into(),
            },
        ]
    );
}

#[test]
fn the_bundle_settings_key_stays_equal_when_main_data_is_preloaded() {
    let input = RootConfig {
        dir: "specs".into(),
        files: None,
        path: None,
        transparent: None,
    };
    let mut config = ResolvedConfig {
        input: Config {
            roots: Some(vec![input.clone()]),
            storybook: Some(StorybookConfig::Folder(".storybook".into())),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: Vec::new(),
        roots: vec![ResolvedRoot {
            input,
            directory: "/repo/specs".into(),
            identity: "/repo/specs".into(),
            storybook: ".storybook".into(),
        }],
    };
    let files = [SourceFile {
        path: "specs/button.stories.ts".into(),
        absolute: "/repo/specs/button.stories.ts".into(),
        identity: "specs/button.stories.ts".into(),
        root_index: 0,
        kind: SourceKind::Stories,
        excluded: false,
    }];
    let side = side();
    let tree = Unimock::new(());
    let bundle = params(&config, &files, &side);
    let before = cache_key(&config, &bundle, &side, &tree).unwrap();
    config.input.storybook = Some(StorybookConfig::Options {
        config: ".storybook".into(),
        url: Some("https://example.com/".into()),
    });
    let reader = Unimock::new(
        StorybookReaderMock::read
            .some_call(matching!(_, ".storybook", false))
            .returns(Ok(StorybookStories {
                main: ".storybook/main.ts".into(),
                entries: Vec::new(),
                inputs: Default::default(),
                dependency_directories: Vec::new(),
            })),
    );
    storybook_roots::expand(&mut config, &tree, &reader).unwrap();
    let bundle = params(&config, &files, &side);
    assert_eq!(cache_key(&config, &bundle, &side, &tree).unwrap(), before);
    let bundle = to_value(bundle).unwrap();
    assert_eq!(bundle["parts"], json!([{"storybook": ".storybook"}]));
    assert_eq!(bundle["fileParts"], json!({"specs/button.stories.ts": 0}));
}

#[test]
fn the_bundle_settings_key_covers_the_roots_of_every_part_and_no_stylesheet_rule() {
    let part = |root: &str| PartConfig {
        dir: Some("second".into()),
        roots: Some(vec![RootConfig {
            dir: root.into(),
            files: None,
            path: None,
            transparent: None,
        }]),
        ..PartConfig::from_flat(&Config::default())
    };
    let key = |second: PartConfig| {
        let config = ResolvedConfig {
            input: Config {
                parts: Some(vec![PartConfig::from_flat(&Config::default()), second]),
                ..Default::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: ResolvedModules::default(),
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        let side = side();
        cache_key(
            &config,
            &params(&config, &[], &side),
            &side,
            &Unimock::new(()),
        )
        .unwrap()
    };
    let before = key(part("specs"));
    assert_ne!(key(part("screens")), before);
    let styled = PartConfig {
        stylesheets: Some(vec![StylesheetRule {
            r#match: "**".into(),
            stylesheets: vec!["site.css".into()],
            light_stylesheets: None,
            dark_stylesheets: None,
        }]),
        ..part("specs")
    };
    assert_eq!(key(styled), before);
}
