//! The Storybook folder of each part, the address of its published Storybook,
//! and the folder identities used by render keys.

use std::collections::BTreeMap;

use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::public_records::CatalogueStory;
use url::Url;

use crate::config::relative;
use crate::config_types::{Config, DEFAULT_STORYBOOK_FOLDER, ResolvedConfig, StorybookConfig};
use crate::config_validation::invalid;
use crate::definition_provider::ProvidedStory;
use crate::discovery::{SourceFile, SourceKind};
use crate::error::Result;

impl StorybookConfig {
    /// Base address of the published Storybook, when configured.
    pub fn url(&self) -> Option<&str> {
        match self {
            Self::Options { url, .. } => url.as_deref(),
            Self::Folder(_) => None,
        }
    }
}

impl ResolvedConfig {
    /// The repository-relative Storybook folder of a part: the folder that its
    /// `storybook` field names, or else `.storybook` in its base folder, which
    /// counts only when it exists.
    pub fn storybook_folder(&self, part: usize) -> String {
        let folder = self
            .part_storybook(part)
            .map_or(DEFAULT_STORYBOOK_FOLDER, StorybookConfig::folder);
        relative(&self.part_local_path(part, folder), &self.repo_root)
    }

    /// Base address of the published Storybook of a part, when configured.
    pub fn storybook_url(&self, part: usize) -> Option<&str> {
        self.part_storybook(part)?.url()
    }

    /// Give each compiled stories file the Storybook folder of its part.
    pub fn storybook_folders(&self, files: &[SourceFile]) -> BTreeMap<String, String> {
        files
            .iter()
            .filter(|file| file.kind == SourceKind::Stories)
            .map(|file| {
                let part = self.part_index_for_root(file.root_index);
                (file.path.clone(), self.storybook_folder(part))
            })
            .collect()
    }

    /// Project authored settings with the effective Storybook folder of each
    /// part, without `url`, in the flat shape and in each part of the parts shape.
    pub fn render_key_settings(&self) -> Config {
        let mut input = self.input.clone();
        let folder = |part| Some(StorybookConfig::Folder(self.storybook_folder(part)));
        match &mut input.parts {
            Some(parts) => {
                for (index, part) in parts.iter_mut().enumerate() {
                    part.storybook = folder(index);
                }
            }
            None => input.storybook = folder(0),
        }
        input
    }

    /// The authored `storybook` field of a part.
    fn part_storybook(&self, part: usize) -> Option<&StorybookConfig> {
        match &self.input.parts {
            Some(parts) => parts.get(part)?.storybook.as_ref(),
            None => self.input.storybook.as_ref(),
        }
    }
}

/// Check the published Storybook URL of a part, whose `storybook` field messages
/// name as `setting`.
pub(crate) fn validate(storybook: Option<&StorybookConfig>, setting: &MessageText) -> Result<()> {
    if let Some(url) = storybook.and_then(StorybookConfig::url)
        && !Url::parse(url).is_ok_and(|parsed| {
            matches!(parsed.scheme(), "http" | "https")
                && parsed.host().is_some()
                && parsed.username().is_empty()
                && parsed.password().is_none()
                && parsed.query().is_none()
                && parsed.fragment().is_none()
        })
    {
        return Err(invalid(
            setting
                .clone()
                .fixed(fixed!(
                    ".url: expected an absolute HTTP or HTTPS URL without a query, fragment, or user info. Got \""
                ))
                .escaped_input(url, Escape::Debug)
                .fixed(fixed!("\"")),
        ));
    }
    Ok(())
}

pub(crate) fn attach(
    entries: &mut [ModelEntry],
    stories: &BTreeMap<String, ProvidedStory>,
    base: Option<&str>,
) {
    if stories.is_empty() {
        return;
    }
    for entry in entries {
        let slug = entry
            .metadata
            .variant_of
            .as_ref()
            .and_then(|parent| entry.metadata.path.strip_prefix(parent))
            .and_then(|suffix| suffix.strip_prefix('/'))
            .unwrap_or("");
        if let EntryContent::Component { story, .. } = &mut entry.content
            && let Some(metadata) = stories.get(slug)
        {
            *story = Some(CatalogueStory {
                name: metadata.name.clone(),
                url: base
                    .zip(metadata.id.as_deref())
                    .map(|(base, id)| url(base, id)),
            });
        }
    }
}

fn url(base: &str, id: &str) -> String {
    let slash = if base.ends_with('/') { "" } else { "/" };
    format!("{base}{slash}?path=/story/{id}")
}

#[cfg(test)]
#[path = "_tests_/storybook_links_tests.rs"]
mod storybook_links_tests;
