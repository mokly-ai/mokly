//! Upward config lookup and confined source-tree path resolution.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::config_inputs::validate_inputs;
use crate::config_paths::{configuration_alias, part_directory, root_directory, storybook_folder};
use crate::config_types::{
    DEFAULT_STORYBOOK_FOLDER, PartConfig, ResolvedConfig, ResolvedRoot, RootConfig,
};
use crate::config_validation::{invalid, parse};
use crate::error::{CatalogueError, Result};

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
            Ok(None) => return Err(invalid(format!("{}: ENOENT", relative(&file, cwd)))),
            Ok(Some(_)) => {
                return Err(invalid(format!(
                    "{} must be a regular JSON file",
                    relative(&file, cwd)
                )));
            }
            Err(error) => {
                return Err(invalid(format!(
                    "{}: {}",
                    relative(&file, cwd),
                    error.code()
                )));
            }
        };
        let bytes = match self.tree.read(&file) {
            Ok(bytes) => bytes,
            Err(error) => {
                return Err(invalid(format!(
                    "{}: {}",
                    relative(&file, cwd),
                    error.code()
                )));
            }
        };
        let text = match String::from_utf8(bytes) {
            Ok(text) => text,
            Err(_) => {
                return Err(invalid(format!(
                    "{}: configuration must be UTF-8 JSON",
                    relative(&lexical_file, cwd)
                )));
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
        let repo_node = project(self.tree.as_ref(), &repository, ".", &mut identities)?;
        let Some(repo_node) = repo_node.filter(|node| node.kind == FileKind::Directory) else {
            return Err(invalid("repoRoot must name an existing directory"));
        };
        let parts = input
            .parts
            .clone()
            .unwrap_or_else(|| vec![PartConfig::from_flat(&input)]);
        let mut part_bases = Vec::new();
        for (part_index, part) in parts.iter().enumerate() {
            let authored = part.dir.as_deref().unwrap_or(".");
            let path = normalize(&directory.join(authored));
            let node = project(
                self.tree.as_ref(),
                &path,
                &format!("parts[{part_index}].dir"),
                &mut identities,
            )?;
            let resolved = if input.parts.is_some() {
                Some(part_directory(
                    self.tree.as_ref(),
                    path,
                    node,
                    &repository,
                    &repo_node.identity,
                    part_index,
                    authored,
                )?)
            } else {
                None
            };
            part_bases.push(resolved.map_or_else(
                || (directory.to_owned(), directory.to_owned()),
                |value| value,
            ));
        }
        let mut projected = Vec::new();
        let mut directories = BTreeSet::new();
        for (part_index, part) in parts.iter().enumerate() {
            let configured = part.roots.clone().unwrap_or_else(|| {
                vec![RootConfig {
                    dir: "specs".into(),
                    files: None,
                    path: None,
                    transparent: None,
                    storybook: None,
                }]
            });
            for (part_root_index, root) in configured.into_iter().enumerate() {
                if root.dir.is_empty() {
                    projected.push((part_index, part_root_index, root, None));
                    continue;
                }
                if invalid_path_text(&root.dir) {
                    let setting = if input.parts.is_some() {
                        format!("parts[{part_index}].roots[{}].dir", part_root_index)
                    } else {
                        format!("roots[{}].dir", part_root_index)
                    };
                    return Err(invalid(format!("{setting}: path traversal {}", root.dir)));
                }
                let path = normalize(&part_bases[part_index].0.join(&root.dir));
                if !directories.insert(path.clone()) {
                    let setting = if input.parts.is_some() {
                        format!("parts[{part_index}].roots[{part_root_index}].dir")
                    } else {
                        format!("roots[{part_root_index}].dir")
                    };
                    return Err(invalid(format!(
                        "{setting}: duplicate directory {}",
                        root.dir
                    )));
                }
                let node = project(
                    self.tree.as_ref(),
                    &path,
                    &relative(&path, &repo_node.identity),
                    &mut identities,
                )?;
                projected.push((part_index, part_root_index, root, Some((path, node))));
            }
        }
        let mut roots = Vec::new();
        for (index, (part_index, part_root_index, root, projection)) in
            projected.into_iter().enumerate()
        {
            let resolved = match projection {
                Some((path, node)) => Some(root_directory(
                    self.tree.as_ref(),
                    path,
                    node,
                    &repository,
                    &repo_node.identity,
                    part_root_index,
                    &root.dir,
                    input.parts.as_ref().map(|_| part_index),
                )?),
                None => None,
            };
            let storybook = match &root.storybook {
                Some(value) => storybook_folder(
                    self.tree.as_ref(),
                    &part_bases[part_index].0,
                    &repo_node.identity,
                    index,
                    value.folder(),
                    input.parts.as_ref().map(|_| part_index),
                )?,
                None => {
                    let path = normalize(&part_bases[part_index].0.join(DEFAULT_STORYBOOK_FOLDER));
                    relative(&path, &repo_node.identity)
                }
            };
            let (directory, identity) = resolved.unwrap_or_else(|| {
                let path = repo_node.identity.join(&storybook);
                (path.clone(), path)
            });
            roots.push(ResolvedRoot {
                input: root,
                directory,
                identity,
                storybook: storybook.into(),
            });
        }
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
            Err(error) => {
                return Err(invalid(format!(
                    "{}: {}",
                    relative(&file, cwd),
                    error.code()
                )));
            }
        }
        if !directory.pop() {
            return Err(CatalogueError::ConfigMissing { searched });
        }
    }
}

fn project(
    tree: &dyn SourceTree,
    path: &Path,
    display: &str,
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
        Err(error) => Err(invalid(format!("{display}: {}", error.code()))),
    }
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

/// Convert an internal source-tree path to repository-relative POSIX spelling.
pub fn relative(path: &Path, repository: &Path) -> String {
    path.strip_prefix(repository)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

#[cfg(test)]
#[path = "_tests_/scale_tests.rs"]
mod scale_tests;

#[cfg(test)]
#[path = "_tests_/config_projection_tests.rs"]
mod config_projection_tests;
