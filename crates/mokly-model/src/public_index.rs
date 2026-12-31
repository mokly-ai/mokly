//! Catalogue index v11, its navigation tree, and historical records.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::axes::{ColorScheme, Viewport};
use crate::nullable::Nullable;
use crate::public_metadata::{CatalogueIdentity, ChangesStatus};
use crate::public_records::{
    CatalogueComponent, CatalogueDocument, CataloguePage, CatalogueScreen, CatalogueUseCase,
    CatalogueView, RemovedCatalogueRecord,
};

/// Public tree nodes. Entry children hold only variants.
#[derive(Serialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum CatalogueNode {
    /// A folder, with its own page of any kind as its first child.
    Folder {
        /// Complete folder path.
        path: String,
        /// Resolved folder title.
        title: String,
        /// Own page path.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        index: Option<String>,
        /// Present as true exactly on hidden folders.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        hidden: Option<True>,
        /// Nonempty current children.
        children: Vec<CatalogueNode>,
    },
    /// One entry row.
    Entry {
        /// Current entry path.
        path: String,
        /// Variants in authored order.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        children: Option<Vec<CatalogueNode>>,
    },
}
/// The literal boolean true used by optional markers.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(try_from = "bool", into = "bool")]
#[ts(type = "true")]
pub struct True;

impl TryFrom<bool> for True {
    type Error = &'static str;
    fn try_from(value: bool) -> Result<Self, Self::Error> {
        if value {
            Ok(Self)
        } else {
            Err("optional marker must be true or absent")
        }
    }
}
impl From<True> for bool {
    fn from(_: True) -> Self {
        true
    }
}

/// Serve render generation fence.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct LiveGeneration {
    /// Hash of all live render inputs.
    pub generation: String,
}

/// Historical preview descriptor, with no current route.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum RemovedPreview {
    /// Removed screen view.
    Screen,
    /// Removed page document.
    Page,
    /// Removed Markdown document.
    Document,
}

/// One removed entry and its historical breadcrumb data.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RemovedEntry {
    /// Historical public record.
    pub entry: RemovedCatalogueRecord,
    /// Base-side resolved folder titles.
    pub folder_titles: Vec<String>,
    /// Required exactly on removed variants.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub parent_title: Option<String>,
    /// Base-scoped historical identity, when available.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub snapshot_id: Option<String>,
    /// Optional historical preview kind.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub preview: Option<RemovedPreview>,
}

/// Complete public catalogue index v11.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueReadModel {
    /// Must equal 11. Readers gate it before decoding.
    #[ts(type = "11")]
    pub schema_version: u32,
    /// Origin-scoped catalogue identity.
    pub identity: CatalogueIdentity,
    /// Build or Serve deployment identity.
    pub deployment_id: String,
    /// Serve publication counter, or zero in a build.
    pub revision: u64,
    /// Comparison base ref when configured.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub base: Option<String>,
    /// Pinned merge base, present exactly while Changes is ready.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub base_commit: Option<String>,
    /// Present only in Serve.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub live: Option<LiveGeneration>,
    /// Comparison preparation state.
    pub changes_status: ChangesStatus,
    /// Root of the generation-pinned comparison, or null.
    pub comparison_url: Nullable<String>,
    /// One tree containing each current entry exactly once.
    pub tree: Vec<CatalogueNode>,
    /// Current screens and variants.
    pub screens: Vec<CatalogueScreen>,
    /// Current pages.
    pub pages: Vec<CataloguePage>,
    /// Current documents.
    pub documents: Vec<CatalogueDocument>,
    /// Current ordered journeys.
    pub use_cases: Vec<CatalogueUseCase>,
    /// Current component parents and variants.
    pub components: Vec<CatalogueComponent>,
    /// Historical entries in canonical order.
    pub removed_entries: Vec<RemovedEntry>,
}

impl CatalogueReadModel {
    /// Find the view of a current screen or component at the supplied axes.
    pub fn current_view(
        &self,
        path: &str,
        viewport: Viewport,
        scheme: ColorScheme,
    ) -> Option<&CatalogueView> {
        self.screens
            .iter()
            .map(|record| (&record.fields().entry, &record.fields().visual))
            .chain(
                self.components
                    .iter()
                    .map(|record| (&record.fields().entry, &record.fields().visual)),
            )
            .find(|(entry, _)| entry.path == path)?
            .1
            .views
            .iter()
            .find(|view| view.viewport == viewport && view.color_scheme == scheme)
    }

    /// Project live eligibility onto the current views. Return whether a marker changed.
    pub fn mark_live_views(
        &mut self,
        mut eligible: impl FnMut(&str, Viewport, ColorScheme) -> bool,
    ) -> bool {
        let mut changed = false;
        let screens = self.screens.iter_mut().map(|record| {
            let fields = record.fields_mut();
            (&fields.entry.path, &mut fields.visual)
        });
        let components = self.components.iter_mut().map(|record| {
            let fields = record.fields_mut();
            (&fields.entry.path, &mut fields.visual)
        });
        for (path, visual) in screens.chain(components) {
            for view in &mut visual.views {
                let live = eligible(path, view.viewport, view.color_scheme).then_some(True);
                changed |= view.live != live;
                view.live = live;
            }
        }
        changed
    }
}
