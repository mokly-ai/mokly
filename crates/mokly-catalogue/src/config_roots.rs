//! Resolve the configured roots of every part from the base folder of their part,
//! and the Storybook folder of every part.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{Node, SourceTree};

use crate::config::{normalize, project, relative};
use crate::config_parts::part_setting;
use crate::config_paths::{DirectoryKind, DirectorySetting, storybook_folder};
use crate::config_types::{
    Config, DEFAULT_STORYBOOK_FOLDER, ResolvedRoot, RootConfig, StorybookConfig,
};
use crate::config_validation::invalid;
use crate::error::Result;

/// One configured root before its existence check.
struct Projected {
    /// The name of the root in messages, such as `parts[1].roots[0]`.
    name: MessageText,
    /// The index of the part of the root.
    part: usize,
    /// The authored root.
    root: RootConfig,
    /// The lexical directory and its projection, when the root names `dir`.
    directory: Option<(PathBuf, Option<Node>)>,
}

/// One configured root after its existence check.
struct Checked {
    /// The index of the part of the root.
    part: usize,
    /// The authored root.
    root: RootConfig,
    /// The lexical directory and its canonical identity, when the root names `dir`.
    directory: Option<(PathBuf, PathBuf)>,
}

/// Resolve the roots of every part in configuration order. The text,
/// traversal, and repeat checks of every root run before the existence checks
/// of any root. The check of the Storybook folder of each part follows them.
pub(crate) fn resolve(
    tree: &dyn SourceTree,
    input: &Config,
    bases: &[PathBuf],
    repo_root: &Path,
    identities: &mut BTreeMap<PathBuf, Option<Node>>,
) -> Result<Vec<ResolvedRoot>> {
    let named = input.parts.is_some();
    let parts = input.effective_parts();
    let mut projected = Vec::new();
    let mut directories = BTreeSet::new();
    for ((part, config), base) in parts.iter().enumerate().zip(bases) {
        let roots = config.roots.clone().unwrap_or_else(|| vec![default_root()]);
        for (position, root) in roots.into_iter().enumerate() {
            let field = MessageText::from(fixed!("roots["))
                .input(position)
                .fixed(fixed!("]"));
            let name = part_setting(named, part, field);
            let directory = if root.dir.is_empty() {
                None
            } else {
                let path = normalize(&base.join(&root.dir));
                directory_setting(&name, &root).lexical(&path, repo_root)?;
                if !directories.insert(path.clone()) {
                    return Err(invalid(
                        name.fixed(fixed!(".dir: duplicate directory "))
                            .input(&root.dir),
                    ));
                }
                let display = MessageText::new().input(relative(&path, repo_root));
                let node = project(tree, &path, &display, identities)?;
                Some((path, node))
            };
            projected.push(Projected {
                name,
                part,
                root,
                directory,
            });
        }
    }
    let checked = projected
        .into_iter()
        .map(|root| checked(tree, repo_root, root))
        .collect::<Result<Vec<_>>>()?;
    let mut checked = checked.into_iter().peekable();
    let mut resolved = Vec::new();
    for ((part, config), base) in parts.iter().enumerate().zip(bases) {
        let name = part_setting(named, part, fixed!("storybook"));
        let folder = storybook(tree, base, repo_root, name, config.storybook.as_ref())?;
        while let Some(root) = checked.next_if(|root| root.part == part) {
            resolved.push(root.resolved(&folder, repo_root));
        }
    }
    Ok(resolved)
}

/// Check that the directory of a root exists.
fn checked(tree: &dyn SourceTree, repo_root: &Path, projected: Projected) -> Result<Checked> {
    let Projected {
        name,
        part,
        root,
        directory,
    } = projected;
    let directory = match directory {
        Some((path, node)) => {
            Some(directory_setting(&name, &root).projected(tree, path, node, repo_root)?)
        }
        None => None,
    };
    Ok(Checked {
        part,
        root,
        directory,
    })
}

impl Checked {
    /// Resolve the root. A root without `dir` takes `folder`, the Storybook folder
    /// of its part, as its directory until its `main.*` expands it.
    fn resolved(self, folder: &str, repo_root: &Path) -> ResolvedRoot {
        let (directory, identity) = self.directory.unwrap_or_else(|| {
            let path = repo_root.join(folder);
            (path.clone(), path)
        });
        ResolvedRoot {
            input: self.root,
            directory,
            identity,
            storybook: Default::default(),
        }
    }
}

/// Resolve the repository-relative Storybook folder of a part: check the folder
/// that its field names, or take `.storybook` in its base folder, which counts
/// only when it exists, so it needs no check.
fn storybook(
    tree: &dyn SourceTree,
    base: &Path,
    repo_root: &Path,
    name: MessageText,
    value: Option<&StorybookConfig>,
) -> Result<String> {
    match value {
        Some(value) => storybook_folder(tree, base, repo_root, name, value.folder()),
        None => Ok(relative(
            &normalize(&base.join(DEFAULT_STORYBOOK_FOLDER)),
            repo_root,
        )),
    }
}

fn directory_setting<'a>(name: &MessageText, root: &'a RootConfig) -> DirectorySetting<'a> {
    DirectorySetting {
        name: name.clone().fixed(fixed!(".dir")),
        value: &root.dir,
        kind: DirectoryKind::Root,
    }
}

fn default_root() -> RootConfig {
    RootConfig {
        dir: "specs".into(),
        files: None,
        path: None,
        transparent: None,
    }
}
