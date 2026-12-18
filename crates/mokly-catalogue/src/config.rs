//! Upward config lookup and confined source-tree path resolution.

use std::collections::BTreeMap;
use std::path::{Component, Path, PathBuf, is_separator};
use std::sync::Arc;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::config_inputs::validate_inputs;
use crate::config_paths::configuration_alias;
use crate::config_types::ResolvedConfig;
use crate::config_validation::{invalid, parse};
use crate::error::{CatalogueError, Result};
use crate::{config_parts, config_roots};

/// Configuration loading and source path projection boundary.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ConfigLoaderMock))]
pub trait ConfigLoader: Send + Sync {
    /// Resolve an explicit file or search upward from the supplied directory.
    fn load(&self, cwd: &Path, explicit: Option<&str>) -> Result<ResolvedConfig>;
}

/// Data-only configuration loader, consumed through `dyn ConfigLoader`.
pub struct Loader {
    /// Read-only working-tree or Git-tree source.
    pub tree: Arc<dyn SourceTree>,
}

impl ConfigLoader for Loader {
    #[tracing::instrument(name = "config.load", skip_all, err)]
    fn load(&self, cwd: &Path, explicit: Option<&str>) -> Result<ResolvedConfig> {
        let file = if let Some(path) = explicit {
            normalize(&cwd.join(path))
        } else {
            find(self.tree.as_ref(), cwd)?
        };
        let lexical_file = file.clone();
        let file = match self.tree.project(&file) {
            Ok(Some(node)) if node.kind == FileKind::File => node.identity,
            Ok(None) => {
                return Err(invalid(
                    MessageText::new()
                        .input(relative(&file, cwd))
                        .fixed(fixed!(": ENOENT")),
                ));
            }
            Ok(Some(_)) => {
                return Err(invalid(
                    MessageText::new()
                        .input(relative(&file, cwd))
                        .fixed(fixed!(" must be a regular JSON file")),
                ));
            }
            Err(error) => return Err(source_failure(&relative(&file, cwd), &error)),
        };
        let bytes = match self.tree.read(&file) {
            Ok(bytes) => bytes,
            Err(error) => return Err(source_failure(&relative(&file, cwd), &error)),
        };
        let text = match String::from_utf8(bytes) {
            Ok(text) => text,
            Err(_) => {
                return Err(invalid(
                    MessageText::new()
                        .input(relative(&lexical_file, cwd))
                        .fixed(fixed!(": configuration must be UTF-8 JSON")),
                ));
            }
        };
        let declared_root = serde_json::from_str::<serde_json::Value>(&text)
            .ok()
            .and_then(|value| {
                value
                    .get("repoRoot")
                    .and_then(serde_json::Value::as_str)
                    .map(str::to_owned)
            });
        let lexical_root = normalize(
            &lexical_file
                .parent()
                .unwrap_or(cwd)
                .join(declared_root.as_deref().unwrap_or(".")),
        );
        let display = if lexical_file.starts_with(&lexical_root) {
            relative(&lexical_file, &lexical_root)
        } else {
            lexical_file.file_name().map_or_else(
                || "mokly.config.json".into(),
                |name| name.to_string_lossy().into_owned(),
            )
        };
        let input = parse(&text, &display)?;
        let directory = file.parent().unwrap_or(cwd);
        let repository = normalize(&directory.join(input.repo_root.as_deref().unwrap_or(".")));
        let mut identities = BTreeMap::new();
        let repo_node = project(
            self.tree.as_ref(),
            &repository,
            &MessageText::from(fixed!(".")),
            &mut identities,
        )?;
        let Some(repo_node) = repo_node.filter(|node| node.kind == FileKind::Directory) else {
            return Err(invalid(fixed!("repoRoot must name an existing directory")));
        };
        let tree = self.tree.as_ref();
        let bases = config_parts::bases(
            tree,
            &input,
            directory,
            &repo_node.identity,
            &mut identities,
        )?;
        let roots =
            config_roots::resolve(tree, &input, &bases, &repo_node.identity, &mut identities)?;
        let mut config = ResolvedConfig {
            input,
            authored_inputs: Vec::new(),
            modules: Default::default(),
            file,
            repo_root: repo_node.identity,
            roots,
        };
        let inputs = validate_inputs(self.tree.as_ref(), &config)?;
        config.authored_inputs = inputs.sources;
        config.modules = inputs.modules;
        if let Some(alias) = configuration_alias(self.tree.as_ref(), &lexical_file, &config)? {
            config.authored_inputs.push(alias);
        }
        Ok(config)
    }
}

fn find(tree: &dyn SourceTree, cwd: &Path) -> Result<PathBuf> {
    let mut directory = cwd.to_owned();
    let mut searched = Vec::new();
    loop {
        searched.push(directory.display().to_string());
        let file = directory.join("mokly.config.json");
        match tree.project(&file) {
            Ok(Some(node)) if node.kind == FileKind::File => return Ok(file),
            Ok(_) => {}
            Err(error) => return Err(source_failure(&relative(&file, cwd), &error)),
        }
        if !directory.pop() {
            return Err(CatalogueError::ConfigMissing { searched });
        }
    }
}

/// Project a path once for each load, and name a failure with `display`.
pub(crate) fn project(
    tree: &dyn SourceTree,
    path: &Path,
    display: &MessageText,
    identities: &mut BTreeMap<PathBuf, Option<Node>>,
) -> Result<Option<Node>> {
    if let Some(node) = identities.get(path) {
        return Ok(node.clone());
    }
    match tree.project(path) {
        Ok(node) => {
            identities.insert(path.into(), node.clone());
            Ok(node)
        }
        Err(error) => Err(invalid(
            display.clone().fixed(fixed!(": ")).input(error.code()),
        )),
    }
}

/// The configuration error of a source-tree failure at a displayed path: the
/// path and the code of the source tree are input.
pub(crate) fn source_failure(display: &str, error: &SourceError) -> CatalogueError {
    invalid(
        MessageText::new()
            .input(display)
            .fixed(fixed!(": "))
            .input(error.code()),
    )
}

pub(crate) fn invalid_path_text(path: &str) -> bool {
    path.contains('\\') || path.chars().any(char::is_control)
}

pub(crate) fn traversal(path: &str) -> bool {
    path.contains('\\')
        || path.split('/').any(|part| part == "..")
        || path.chars().any(char::is_control)
}

/// Normalize lexical dot segments before checking repository confinement.
pub fn normalize(path: &Path) -> PathBuf {
    let mut result = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                result.pop();
            }
            _ => result.push(component),
        }
    }
    result
}

/// Spell a source-tree path with '/' separators, relative to the repository when possible.
/// Keep repeated separators and dot segments in the remaining path.
pub fn relative(path: &Path, repository: &Path) -> String {
    path.strip_prefix(repository)
        .unwrap_or(path)
        .to_string_lossy()
        .split(is_separator)
        .collect::<Vec<_>>()
        .join("/")
}

#[cfg(test)]
#[path = "_tests_/scale_tests.rs"]
mod scale_tests;

#[cfg(test)]
#[path = "_tests_/config_projection_tests.rs"]
mod config_projection_tests;
