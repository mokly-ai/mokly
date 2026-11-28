//! Published Storybook addresses are catalogue metadata.

use std::collections::BTreeMap;

use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::public_records::CatalogueStory;
use url::Url;

use crate::config_types::{Config, RootConfig, StorybookConfig};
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

    /// Authored root settings that can affect rendering and comparison.
    pub fn without_storybook_url(&self) -> Self {
        let mut root = self.clone();
        if let Some(StorybookConfig::Options { url, .. }) = &mut root.storybook {
            *url = None;
        }
        root
    }
}

impl Config {
    /// Authored settings with the publication-only Storybook addresses removed.
    pub fn without_storybook_urls(&self) -> Self {
        Self {
            roots: self.roots.as_ref().map(|roots| {
                roots
                    .iter()
                    .map(RootConfig::without_storybook_url)
                    .collect()
            }),
            ..self.clone()
        }
    }
}

pub(crate) fn validate(root: &RootConfig, index: usize) -> Result<()> {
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
            "roots[{index}].storybook.url: expected an absolute HTTP or HTTPS URL without a query, fragment, or user info. Got {url:?}"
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
