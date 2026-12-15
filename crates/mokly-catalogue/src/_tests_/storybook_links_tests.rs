//! Storybook folder identity is independent of its authored form and URL.

use serde_json::json;

use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig, StorybookConfig};

#[test]
fn render_keys_use_the_effective_storybook_folder_of_each_part() {
    for (authored, flat, part) in [
        (json!(null), "tools/.storybook", "docs/.storybook"),
        (json!("./.storybook"), "tools/.storybook", "docs/.storybook"),
        (
            json!({"config": "./.storybook", "url": "https://example.com/"}),
            "tools/.storybook",
            "docs/.storybook",
        ),
        (
            json!({"config": "../packages/ui/.storybook"}),
            "packages/ui/.storybook",
            "packages/ui/.storybook",
        ),
    ] {
        let storybook: Option<StorybookConfig> = serde_json::from_value(authored.clone()).unwrap();
        let config = ResolvedConfig {
            input: Config {
                storybook: storybook.clone(),
                ..Default::default()
            },
            file: "/repo/tools/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: Default::default(),
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        assert_eq!(
            config.render_key_settings().storybook,
            Some(StorybookConfig::Folder(flat.into())),
            "{authored}"
        );
        let parts = ResolvedConfig {
            input: Config {
                parts: Some(vec![
                    PartConfig::from_flat(&Config::default()),
                    PartConfig {
                        dir: Some("../docs".into()),
                        ..PartConfig::from_flat(&config.input)
                    },
                ]),
                ..Default::default()
            },
            ..config
        };
        let settings = parts.render_key_settings().parts.unwrap();
        assert_eq!(
            settings
                .iter()
                .map(|part| part.storybook.clone())
                .collect::<Vec<_>>(),
            [
                Some(StorybookConfig::Folder("tools/.storybook".into())),
                Some(StorybookConfig::Folder(part.into())),
            ],
            "{authored}"
        );
    }
}
