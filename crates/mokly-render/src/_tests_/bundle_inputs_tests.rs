//! Bundle settings use resolved renderer and Storybook paths.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_catalogue::storybook_roots::StorybookMain;
use mokly_sidecar::methods::ModuleResolution;
use mokly_sidecar::storybook::StorybookFolders;
use unimock::Unimock;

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
    for (file, renderer, expected) in [
        (
            "/repo/app/mokly.config.json",
            "../renderer.tsx",
            "renderer.tsx",
        ),
        (
            "/repo/mokly.config.json",
            "app/../renderer.tsx",
            "renderer.tsx",
        ),
        (
            "/repo/mokly.config.json",
            "lib/./renderer.tsx",
            "lib/renderer.tsx",
        ),
        (
            "/repo/mokly.config.json",
            "lib//renderer.tsx",
            "lib/renderer.tsx",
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
                renderer: Some(expected.into()),
                ..Default::default()
            },
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        assert_eq!(
            params(&config, &[], &side()).renderer.as_deref(),
            Some(expected),
            "{renderer}"
        );
    }
}

#[test]
fn the_bundle_settings_key_stays_equal_when_main_data_is_preloaded() {
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let side = side();
    let tree = Unimock::new(());
    let mut bundle = params(&config, &[], &side);
    let files = BTreeMap::from([("specs/button.stories.ts".into(), ".storybook".into())]);
    bundle.storybook_folders = StorybookFolders::Files(files.clone());
    let before = cache_key(&config, &bundle, &side, &tree).unwrap();
    bundle.storybook_folders = StorybookFolders::new(
        files,
        BTreeMap::from([(".storybook".into(), Arc::new(StorybookMain::default()))]),
    );
    assert_eq!(cache_key(&config, &bundle, &side, &tree).unwrap(), before);
}
