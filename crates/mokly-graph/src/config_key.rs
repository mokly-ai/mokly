//! Resolved source identities participate in configuration keys without absolute paths.

use mokly_catalogue::config::relative;
use mokly_catalogue::config_compiler::CompilerConfig;
use mokly_catalogue::config_types::ResolvedConfig;
use serde_json::json;

use crate::key::{NodeKey, NodeKind, data_key};

pub(crate) fn resolved(config: &ResolvedConfig, version: &str) -> NodeKey {
    let mut input = config.render_key_settings();
    input.repo_root = Some(".".into());
    match &mut input.parts {
        Some(parts) => {
            for (index, part) in parts.iter_mut().enumerate() {
                part.renderer = config.part_renderer(index).map(str::to_owned);
                part.postcss = config.part_postcss(index).map(str::to_owned);
            }
        }
        None => {
            input.renderer = config.part_renderer(0).map(str::to_owned);
            input.postcss = config.part_postcss(0).map(str::to_owned);
        }
    }
    if let Some(CompilerConfig::Options(options)) = &mut input.compiler {
        options.config.clone_from(&config.modules.compiler_config);
    }
    let settings = serde_json::to_value(&input)
        .expect("configuration fields contain only JSON values and string keys");
    let roots: Vec<_> = config
        .roots
        .iter()
        .map(|root| {
            let mut identity = json!({
                "directory":relative(&root.directory,&config.repo_root),
                "identity":relative(&root.identity,&config.repo_root),
            });
            if root.from_storybook_main() {
                identity["files"] = json!(root.input.files);
            }
            identity
        })
        .collect();
    let discovery = config.storybook_discovery_inputs();
    let inputs: Vec<_> = config
        .authored_inputs
        .iter()
        .map(|path| relative(path, &config.repo_root))
        .filter(|path| !discovery.contains_key(path.as_str()))
        .collect();
    let data = json!({"config":settings,"file":relative(&config.file,&config.repo_root),"roots":roots,"inputs":inputs,"version":version});
    data_key(NodeKind::Config, data)
}

#[cfg(test)]
#[path = "_tests_/config_key_tests.rs"]
mod config_key_tests;
