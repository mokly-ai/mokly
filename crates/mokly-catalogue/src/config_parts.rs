//! Configuration parts: the part shape, the base folder of each part, the part
//! of each root, and the names of part settings in messages.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{Node, SourceTree};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::config::{normalize, project, relative};
use crate::config_paths::{DirectoryKind, DirectorySetting, confined_to_repository};
use crate::config_types::{Config, ResolvedConfig, RootConfig, StorybookConfig, StylesheetRule};
use crate::config_validation::invalid;
use crate::error::Result;

/// The part fields, in the order in which the shape check names them.
const PART_FIELDS: [Fixed; 5] = [
    fixed!("roots"),
    fixed!("renderer"),
    fixed!("postcss"),
    fixed!("stylesheets"),
    fixed!("storybook"),
];

/// One product of a catalogue: its base folder and its own setup.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(optional_fields)]
pub struct PartConfig {
    /// Configuration-relative base folder; the configuration directory by default.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dir: Option<String>,
    /// Root definitions relative to the base folder.
    pub roots: Option<Vec<RootConfig>>,
    /// React renderer module relative to the base folder.
    pub renderer: Option<String>,
    /// PostCSS module relative to the base folder.
    pub postcss: Option<String>,
    /// Route-to-stylesheet rules whose local paths resolve from the base folder.
    pub stylesheets: Option<Vec<StylesheetRule>>,
    /// Storybook folder relative to the base folder, with the address of its
    /// published Storybook.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub storybook: Option<StorybookConfig>,
}

impl PartConfig {
    /// Build the one part that the flat shape holds at the top level.
    pub fn from_flat(config: &Config) -> Self {
        Self {
            dir: None,
            roots: config.roots.clone(),
            renderer: config.renderer.clone(),
            postcss: config.postcss.clone(),
            stylesheets: config.stylesheets.clone(),
            storybook: config.storybook.clone(),
        }
    }
}

impl Config {
    /// The parts in configuration order. The flat shape is one part.
    pub fn effective_parts(&self) -> Vec<PartConfig> {
        self.parts
            .clone()
            .unwrap_or_else(|| vec![PartConfig::from_flat(self)])
    }
}

/// Reject a top-level part field beside `parts` before the schema check, so
/// that this message wins over the message of the schema.
pub(crate) fn shape(value: &Value) -> Result<()> {
    if value.get("parts").is_none() {
        return Ok(());
    }
    match PART_FIELDS
        .into_iter()
        .find(|field| value.get(field.as_str()).is_some())
    {
        Some(field) => Err(invalid(MessageText::from(field).fixed(fixed!(
            ": a configuration with parts sets this field in a part, not at the top level"
        )))),
        None => Ok(()),
    }
}

/// The name of a part field in messages: the field in the flat shape, and
/// `parts[{part}].{field}` in the parts shape. Mokly's words are fixed: the
/// part number is input, and the field keeps its parts.
pub(crate) fn part_setting(parts: bool, part: usize, field: impl Into<MessageText>) -> MessageText {
    if parts {
        MessageText::from(fixed!("parts["))
            .input(part)
            .fixed(fixed!("]."))
            .append(field.into())
    } else {
        field.into()
    }
}

/// Resolve the lexical base folder of each part in configuration order. The
/// flat shape and a part without `dir` use the configuration directory.
pub(crate) fn bases(
    tree: &dyn SourceTree,
    input: &Config,
    directory: &Path,
    repo_root: &Path,
    identities: &mut BTreeMap<PathBuf, Option<Node>>,
) -> Result<Vec<PathBuf>> {
    let Some(parts) = &input.parts else {
        return Ok(vec![directory.to_owned()]);
    };
    let mut bases = Vec::with_capacity(parts.len());
    for (index, part) in parts.iter().enumerate() {
        let Some(value) = part.dir.as_deref() else {
            bases.push(directory.to_owned());
            continue;
        };
        let setting = DirectorySetting {
            name: MessageText::from(fixed!("parts["))
                .input(index)
                .fixed(fixed!("].dir")),
            value,
            kind: DirectoryKind::Part,
        };
        let path = normalize(&directory.join(value));
        let (path, _) = setting.check(tree, path, repo_root, |path| {
            project(tree, path, &setting.name, identities)
        })?;
        bases.push(path);
    }
    Ok(bases)
}

impl ResolvedConfig {
    /// The parts in configuration order. The flat shape is one part.
    pub fn parts(&self) -> Vec<PartConfig> {
        self.input.effective_parts()
    }

    /// The number of parts. The flat shape is one part.
    pub fn part_count(&self) -> usize {
        self.input.parts.as_ref().map_or(1, Vec::len)
    }

    /// The part of the configured root that owns a resolved root. A root that
    /// `main.*` of a Storybook folder gives keeps the part of its configured root.
    pub fn part_index_for_root(&self, root_index: usize) -> usize {
        let configured = self
            .roots
            .get(root_index)
            .map_or(root_index, |root| root.configured_index(root_index));
        self.configured_root(configured).0
    }

    /// The part of a configured root, and the place of the root in that part.
    pub(crate) fn configured_root(&self, configured: usize) -> (usize, usize) {
        let mut start = 0;
        for (part, value) in self.input.parts.iter().flatten().enumerate() {
            let count = value.roots.as_ref().map_or(1, Vec::len);
            if configured < start + count {
                return (part, configured - start);
            }
            start += count;
        }
        (0, configured)
    }

    /// The name of a configured root in messages, such as `roots[0]` in the
    /// flat shape or `parts[1].roots[0]` in the parts shape.
    pub(crate) fn root_setting(&self, configured: usize) -> MessageText {
        let (part, position) = self.configured_root(configured);
        let field = MessageText::from(fixed!("roots["))
            .input(position)
            .fixed(fixed!("]"));
        self.part_setting(part, field)
    }

    /// The name of a field of a part in messages.
    pub(crate) fn part_setting(&self, part: usize, field: impl Into<MessageText>) -> MessageText {
        part_setting(self.input.parts.is_some(), part, field)
    }

    /// The base folder of a part as a repository-relative POSIX path, empty for
    /// the repository root. Loading checks that it lies inside the repository.
    pub fn part_folder(&self, part: usize) -> String {
        relative(&self.part_directory(part), &self.repo_root)
    }

    /// The lexical base folder of a part in the source tree.
    pub(crate) fn part_directory(&self, part: usize) -> PathBuf {
        let folder = self
            .input
            .parts
            .as_ref()
            .and_then(|parts| parts.get(part)?.dir.as_deref())
            .unwrap_or(".");
        normalize(&self.file.parent().unwrap_or(&self.repo_root).join(folder))
    }

    /// The source-tree path that a value relative to the base folder of a part
    /// names. Loading projects this path for every check.
    pub(crate) fn part_local_path(&self, part: usize, value: &str) -> PathBuf {
        normalize(&self.part_directory(part).join(value))
    }

    /// The repository-relative POSIX path that a value relative to the base
    /// folder of a part names, or none for a value that leaves the repository.
    pub fn part_repository_path(&self, part: usize, value: &str) -> Option<String> {
        let path = self.part_local_path(part, value);
        confined_to_repository(&self.repo_root, &[&path]).then(|| relative(&path, &self.repo_root))
    }

    /// The stylesheet rules of a part, in authored order. They apply only to
    /// the documents of the part's own entries.
    pub fn part_stylesheets(&self, part: usize) -> &[StylesheetRule] {
        match &self.input.parts {
            Some(parts) => parts.get(part).and_then(|part| part.stylesheets.as_deref()),
            None => self.input.stylesheets.as_deref(),
        }
        .unwrap_or_default()
    }
}

#[cfg(test)]
#[path = "_tests_/config_parts_tests.rs"]
mod config_parts_tests;

#[cfg(test)]
#[path = "_tests_/config_parts_storybook_tests.rs"]
mod config_parts_storybook_tests;
