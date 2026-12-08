//! Configuration keys include every authored part.

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};

use super::resolved;

#[test]
fn editing_the_second_part_renderer_moves_the_configuration_key() {
    let key = |renderer: &str| {
        let part = |dir: &str, renderer: &str| PartConfig {
            dir: Some(dir.into()),
            renderer: Some(renderer.into()),
            ..PartConfig::from_flat(&Config::default())
        };
        let config = ResolvedConfig {
            input: Config {
                parts: Some(vec![
                    part("first", "renderer.tsx"),
                    part("second", renderer),
                ]),
                ..Default::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: ResolvedModules {
                renderers: vec![
                    Some("first/renderer.tsx".into()),
                    Some(format!("second/{renderer}")),
                ],
                ..Default::default()
            },
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        resolved(&config, "test")
    };
    assert_ne!(key("renderer.tsx"), key("other.tsx"));
}
