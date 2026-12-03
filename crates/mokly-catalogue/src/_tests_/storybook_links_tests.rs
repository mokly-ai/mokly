//! Storybook folder identity is independent of its authored form and URL.

use serde_json::json;

use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig, StorybookConfig};

#[test]
fn render_keys_use_the_effective_storybook_folder() {
    for (authored, folder) in [
        (json!({"dir": "specs"}), ".storybook"),
        (
            json!({"dir": "specs", "storybook": "./.storybook"}),
            ".storybook",
        ),
        (
            json!({"dir": "specs", "storybook": {"config": "./.storybook", "url": "https://example.com/"}}),
            ".storybook",
        ),
        (
            json!({"dir": "specs", "storybook": {"config": "../packages/ui/.storybook"}}),
            "packages/ui/.storybook",
        ),
    ] {
        let input: RootConfig = serde_json::from_value(authored.clone()).unwrap();
        let config = ResolvedConfig {
            input: Config {
                roots: Some(vec![input.clone()]),
                ..Default::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: Default::default(),
            authored_inputs: Vec::new(),
            roots: vec![ResolvedRoot {
                input,
                directory: "/repo/specs".into(),
                identity: "/repo/specs".into(),
                storybook: folder.into(),
            }],
        };
        let expected = Some(StorybookConfig::Folder(folder.into()));
        assert_eq!(
            config.render_key_settings().roots.unwrap()[0].storybook,
            expected,
            "{authored}"
        );
        assert_eq!(
            config.roots[0].render_key_settings().storybook,
            expected,
            "{authored}"
        );
    }
}
