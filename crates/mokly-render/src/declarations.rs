//! Public component stylesheets are checked before any document render.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::config_compiler::CompilerName;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_css::vite;
use mokly_graph::delivery_inputs::DeclaredStylesheets;
use mokly_graph::policy::FilePolicy;
use mokly_graph::styles::local_roots;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::SourceTree;

use crate::error::{InternalError, RenderError, Result};

pub(crate) fn validate(
    tree: Arc<dyn SourceTree>,
    config: &ResolvedConfig,
    catalogue: &mut PreparedCatalogue,
) -> Result<BTreeMap<String, DeclaredStylesheets>> {
    let policy = match FilePolicy::new(
        tree.clone(),
        config,
        &catalogue.model.sources,
        BTreeMap::new(),
        None,
    ) {
        Ok(policy) => policy,
        Err(source) => {
            return Err(RenderError::Graph {
                source: Box::new(source),
            });
        }
    };
    let configured: BTreeSet<_> = local_roots(config, &BTreeMap::new()).into_keys().collect();
    let mut declarations = BTreeMap::new();
    for entry in catalogue
        .model
        .entries
        .iter()
        .filter(|entry| entry.metadata.variant_of.is_none())
    {
        let Some(render) = catalogue.javascript.entries.get(&entry.metadata.path) else {
            continue;
        };
        let part = config.part_index_for_root(entry.metadata.root_index);
        let mut seen: BTreeMap<PathBuf, String> = BTreeMap::new();
        let mut paths = Vec::new();
        for path in &render.stylesheets {
            let lowercase = path.to_ascii_lowercase();
            if path.is_empty()
                || path.starts_with('/')
                || path.contains(['\\', ':', '?', '#', '\0'])
                || path.split('/').any(|part| matches!(part, "" | "." | ".."))
                || !(lowercase.ends_with(".css")
                    || match config.compiler() {
                        CompilerName::Mokly => false,
                        CompilerName::Vite => vite::stylesheet(&lowercase),
                    })
            {
                return Err(RenderError::StylesheetPath {
                    component: entry.metadata.path.clone(),
                    path: path.clone(),
                });
            }
            let Some(logical) = config.part_repository_path(part, path) else {
                return Err(RenderError::StylesheetPath {
                    component: entry.metadata.path.clone(),
                    path: path.clone(),
                });
            };
            if let Err(source) = policy.stylesheet_input(&logical, configured.contains(&logical)) {
                return Err(RenderError::StylesheetPolicy {
                    component: entry.metadata.path.clone(),
                    path: path.clone(),
                    source,
                });
            }
            let node = match tree.project(&config.repo_root.join(&logical)) {
                Ok(Some(node)) => node,
                Ok(None) => {
                    return Err(RenderError::StylesheetPath {
                        component: entry.metadata.path.clone(),
                        path: path.clone(),
                    });
                }
                Err(source) => return Err(InternalError::Source { source }.into()),
            };
            if let Some(first) = seen.get(&node.identity) {
                catalogue.warnings.push(Warning {
                    code: "duplicate-component-stylesheet",
                    subject: WarningSubject::Component(entry.metadata.path.clone()),
                    message: MessageText::from(fixed!("duplicate component stylesheet \""))
                        .escaped_input(first, Escape::JsonValue)
                        .fixed(fixed!("\" is ignored; it is linked once.")),
                });
            } else {
                seen.insert(node.identity, path.clone());
                paths.push(logical);
            }
        }
        if !paths.is_empty() {
            declarations.insert(
                entry.metadata.path.clone(),
                DeclaredStylesheets { part, paths },
            );
        }
    }
    Ok(declarations)
}
