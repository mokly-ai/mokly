//! Configuration path spellings, the shared check of directory settings, and
//! retained module identities.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::config::{invalid_path_text, normalize, relative, source_failure};
use crate::config_links;
use crate::config_types::ResolvedConfig;
use crate::config_validation::invalid;
use crate::discovery::{SourceFile, SourceKind};
use crate::error::{CatalogueError, Result};

/// Check lexical and projected paths against the resolved repository root.
pub(crate) fn confined_to_repository(repo_root: &Path, paths: &[&Path]) -> bool {
    paths.iter().all(|path| path.starts_with(repo_root))
}

/// The directory settings that share one check of existence, traversal, and links.
#[derive(Clone, Copy)]
pub(crate) enum DirectoryKind {
    /// The `dir` of a root.
    Root,
    /// The `dir` of a part.
    Part,
    /// A named Storybook folder.
    Storybook,
}

/// One authored directory setting and its name in messages.
pub(crate) struct DirectorySetting<'a> {
    /// The JSON path of the setting, such as `parts[1].roots[0].dir`: its
    /// words fixed, and each index input.
    pub(crate) name: MessageText,
    /// The authored value.
    pub(crate) value: &'a str,
    /// The kind of directory, which words the message of a missing directory.
    pub(crate) kind: DirectoryKind,
}

impl DirectorySetting<'_> {
    /// Check the authored text and the lexical path before any projection, so
    /// that both source trees reject a path outside the repository in one way.
    pub(crate) fn lexical(&self, path: &Path, repo_root: &Path) -> Result<()> {
        if invalid_path_text(self.value) {
            return Err(invalid(
                self.name
                    .clone()
                    .fixed(fixed!(": path traversal "))
                    .input(self.value),
            ));
        }
        if !confined_to_repository(repo_root, &[path]) {
            return Err(self.outside());
        }
        Ok(())
    }

    /// Check that the projected node is an existing directory inside the
    /// repository, and name a symbolic link that hides the directory.
    pub(crate) fn projected(
        &self,
        tree: &dyn SourceTree,
        path: PathBuf,
        node: Option<Node>,
        repo_root: &Path,
    ) -> Result<(PathBuf, PathBuf)> {
        let Some(node) = node.filter(|node| node.kind == FileKind::Directory) else {
            return Err(
                config_links::link_error(tree, &path, repo_root, &self.name, self.value)
                    .unwrap_or_else(|| self.missing()),
            );
        };
        if !confined_to_repository(repo_root, &[&node.identity]) {
            return Err(self.outside());
        }
        Ok((path, node.identity))
    }

    /// Run both checks around one projection of the lexical path.
    pub(crate) fn check(
        &self,
        tree: &dyn SourceTree,
        path: PathBuf,
        repo_root: &Path,
        project: impl FnOnce(&Path) -> Result<Option<Node>>,
    ) -> Result<(PathBuf, PathBuf)> {
        self.lexical(&path, repo_root)?;
        let node = project(&path)?;
        self.projected(tree, path, node, repo_root)
    }

    fn outside(&self) -> CatalogueError {
        invalid(
            self.name
                .clone()
                .fixed(fixed!(": "))
                .input(self.value)
                .fixed(fixed!(" is outside repoRoot")),
        )
    }

    fn missing(&self) -> CatalogueError {
        let mut message = self.name.clone().fixed(fixed!(": "));
        match self.kind {
            DirectoryKind::Root => message.push_fixed(fixed!("root is ")),
            DirectoryKind::Part => message.push_fixed(fixed!("part is ")),
            DirectoryKind::Storybook => {}
        }
        invalid(
            message
                .fixed(fixed!("not an existing directory: "))
                .input(self.value),
        )
    }
}

/// Resolve a named Storybook folder from the base folder of its part, as a
/// repository-relative path.
pub(crate) fn storybook_folder(
    tree: &dyn SourceTree,
    base: &Path,
    repo_root: &Path,
    name: MessageText,
    folder: &str,
) -> Result<String> {
    let setting = DirectorySetting {
        name,
        value: folder,
        kind: DirectoryKind::Storybook,
    };
    let (path, _) = setting.check(tree, normalize(&base.join(folder)), repo_root, |path| {
        tree.project(path).map_err(|error| {
            invalid(
                setting
                    .name
                    .clone()
                    .fixed(fixed!(": "))
                    .input(folder)
                    .fixed(fixed!(": "))
                    .input(error.code()),
            )
        })
    })?;
    Ok(relative(&path, repo_root))
}

impl ResolvedConfig {
    /// The repository-relative POSIX path that a config-relative value names:
    /// the value joined to the configuration directory, without `.`, `..`, or
    /// empty segments. A symbolic link before `..` does not change it. The
    /// repository root itself is empty. A value that leaves `repo_root` has
    /// no repository path; loading rejects every such configured value.
    pub fn repository_path(&self, value: &str) -> Option<String> {
        let path = self.local_path(value);
        confined_to_repository(&self.repo_root, &[&path]).then(|| relative(&path, &self.repo_root))
    }

    /// The resolved repository-relative identity of the renderer module of a
    /// part, when the part names one.
    pub fn part_renderer(&self, part: usize) -> Option<&str> {
        self.modules.renderers.get(part)?.as_deref()
    }

    /// Give each entry module and stories file the renderer of its part, when
    /// its part names one.
    pub fn file_renderers(&self, files: &[SourceFile]) -> BTreeMap<String, String> {
        files
            .iter()
            .filter(|file| matches!(file.kind, SourceKind::Module | SourceKind::Stories))
            .filter_map(|file| {
                let renderer = self.part_renderer(self.part_index_for_root(file.root_index))?;
                Some((file.path.clone(), renderer.to_owned()))
            })
            .collect()
    }

    /// The resolved repository-relative identity of the PostCSS module of a
    /// part, when the part names one under Mokly's own compiler.
    pub fn part_postcss(&self, part: usize) -> Option<&str> {
        self.modules.postcss_modules.get(part)?.as_deref()
    }

    /// Package roots as repository paths, in authored order. Every consumer
    /// inside the configured repository reads this form.
    pub fn package_roots(&self) -> Vec<String> {
        self.package_root_folders()
            .iter()
            .map(|folder| relative(folder, &self.repo_root))
            .collect()
    }

    /// Package roots as absolute folders, in authored order, for a consumer
    /// with another base than the configured repository.
    pub fn package_root_folders(&self) -> Vec<PathBuf> {
        self.authored_package_roots()
            .map(|root| self.local_path(root))
            .filter(|folder| confined_to_repository(&self.repo_root, &[folder]))
            .collect()
    }

    /// Package-root spellings before lexical normalization.
    pub(crate) fn authored_package_roots(&self) -> impl Iterator<Item = &String> {
        self.input
            .module_resolution
            .iter()
            .flat_map(|module| module.package_roots.iter().flatten())
    }

    /// The source-tree path that a config-relative value names. Loading
    /// projects this path for every check.
    pub(crate) fn local_path(&self, value: &str) -> PathBuf {
        normalize(&self.file.parent().unwrap_or(&self.repo_root).join(value))
    }
}

/// Keep the selected filename while resolving aliases above the repository.
pub(crate) fn configuration_alias(
    tree: &dyn SourceTree,
    lexical: &Path,
    config: &ResolvedConfig,
) -> Result<Option<PathBuf>> {
    if lexical == config.file {
        return Ok(None);
    }
    let alias = if lexical.starts_with(&config.repo_root) {
        lexical.to_owned()
    } else if let Some(parent) = lexical.parent() {
        match tree.project(parent) {
            Ok(Some(node)) if node.identity.starts_with(&config.repo_root) => {
                node.identity.join(lexical.file_name().unwrap_or_default())
            }
            Ok(_) => return Ok(None),
            Err(error) => {
                return Err(source_failure(&relative(parent, &config.repo_root), &error));
            }
        }
    } else {
        return Ok(None);
    };
    Ok((alias != config.file).then_some(alias))
}

#[cfg(test)]
#[path = "_tests_/repository_path_tests.rs"]
mod repository_path_tests;
