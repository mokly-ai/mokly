//! Published Storybook addresses and the folder identities used by render keys.

use std::collections::BTreeMap;

use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::public_records::CatalogueStory;
use url::Url;

use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig, StorybookConfig};
use crate::config_validation::invalid;
use crate::definition_provider::ProvidedStory;
use crate::error::Result;

impl RootConfig {
    /// Base address of the published Storybook, when configured.
    pub fn storybook_url(&self) -> Option<&str> {
        match &self.storybook {
            Some(StorybookConfig::Options { url, .. }) => url.as_deref(),
            _ => None,
        }
    }
}

impl ResolvedRoot {
    /// Root settings for render and comparison keys, using the effective folder.
    pub fn render_key_settings(&self) -> RootConfig {
        RootConfig {
            storybook: Some(self.storybook_key()),
            ..self.input.clone()
        }
    }

    fn storybook_key(&self) -> StorybookConfig {
        StorybookConfig::Folder(self.storybook.as_str().into())
    }
}

impl ResolvedConfig {
    /// Project authored settings with each configured root's effective Storybook
    /// folder, in the flat shape and in each part of the parts shape.
    pub fn render_key_settings(&self) -> Config {
        let mut input = self.input.clone();
        for (index, root) in self.roots.iter().enumerate() {
            let configured = root.configured_index(index);
            let authored = match &mut input.parts {
                Some(parts) => {
                    let (part, position) = self.configured_root(configured);
                    parts
                        .get_mut(part)
                        .and_then(|part| part.roots.as_mut()?.get_mut(position))
                }
                None => input
                    .roots
                    .as_mut()
                    .and_then(|roots| roots.get_mut(configured)),
            };
            if let Some(authored) = authored {
                authored.storybook = Some(root.storybook_key());
            }
        }
        input
    }
}

/// Check the published Storybook URL of a root, which messages name as `setting`.
pub(crate) fn validate(root: &RootConfig, setting: &str) -> Result<()> {
    if let Some(url) = root.storybook_url()
        && !Url::parse(url).is_ok_and(|parsed| {
            matches!(parsed.scheme(), "http" | "https")
                && parsed.host().is_some()
                && parsed.username().is_empty()
                && parsed.password().is_none()
                && parsed.query().is_none()
                && parsed.fragment().is_none()
        })
    {
        return Err(invalid(format!(
            "{setting}.storybook.url: expected an absolute HTTP or HTTPS URL without a query, fragment, or user info. Got {url:?}"
        )));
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
