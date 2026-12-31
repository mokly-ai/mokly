//! Catalogue index entry records, without usage or resource evidence.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::axes::{ColorScheme, Viewport};
use crate::catalogue::UseCaseStep;
use crate::public_index::True;
use crate::public_metadata::{CatalogueEntry, ComparisonSelection};
use crate::public_visual::Absent;

pub use crate::public_removed::{
    RemovedCatalogueComponent, RemovedCatalogueRecord, RemovedCatalogueScreen,
};
pub use crate::public_visual::{
    CatalogueComponent, CatalogueComponentFields, CatalogueComponentKind, CatalogueComponentParent,
    CatalogueComponentVariant, CatalogueScreen, CatalogueScreenFields, CatalogueScreenKind,
    CatalogueScreenParent, CatalogueScreenVariant,
};

/// The index axes and comparison state of one view.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[serde(bound(deserialize = "L: Deserialize<'de>"))]
pub struct CatalogueView<L = True> {
    /// Viewport axis.
    pub viewport: Viewport,
    /// Color scheme axis.
    pub color_scheme: ColorScheme,
    /// View comparison availability.
    pub comparison: ComparisonSelection,
    /// Present as true only on a current view that can run live.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "read_live"
    )]
    #[ts(optional)]
    pub live: Option<L>,
}

fn read_live<'de, L: Deserialize<'de>, D: serde::Deserializer<'de>>(
    value: D,
) -> Result<Option<L>, D::Error> {
    L::deserialize(value).map(Some)
}

/// Public view axes.
pub type CatalogueVisual<L = True> = VisualFields<L>;

/// Public view axes for the record's marker type.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "CatalogueVisual")]
pub struct VisualFields<L> {
    /// Effective schemes, light first.
    pub color_schemes: Vec<ColorScheme>,
    /// Views in viewport and scheme order.
    pub views: Vec<CatalogueView<L>>,
}

impl CatalogueVisual {
    pub(crate) fn historical(self) -> CatalogueVisual<Absent> {
        CatalogueVisual {
            color_schemes: self.color_schemes,
            views: self
                .views
                .into_iter()
                .map(|view| CatalogueView {
                    viewport: view.viewport,
                    color_scheme: view.color_scheme,
                    comparison: view.comparison,
                    live: None,
                })
                .collect(),
        }
    }
}

/// The story rendered by one component page.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct CatalogueStory {
    /// Display name in Storybook.
    pub name: String,
    /// Address in the published Storybook, when available.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub url: Option<String>,
}

/// Literal page record discriminant.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub enum CataloguePageKind {
    /// The page kind.
    #[serde(rename = "page")]
    Value,
}

/// Public page entry.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CataloguePage {
    /// Literal entry kind.
    pub kind: CataloguePageKind,
    /// Common entry metadata.
    #[serde(flatten)]
    pub entry: CatalogueEntry,
    /// Content id of the entry detail file.
    pub detail_id: String,
}

/// Literal document record discriminant.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub enum CatalogueDocumentKind {
    /// The document kind.
    #[serde(rename = "document")]
    Value,
}

/// Public document entry.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueDocument {
    /// Literal entry kind.
    pub kind: CatalogueDocumentKind,
    /// Common entry metadata.
    #[serde(flatten)]
    pub entry: CatalogueEntry,
    /// Content id of the entry detail file.
    pub detail_id: String,
    /// Effective document schemes.
    pub color_schemes: Vec<ColorScheme>,
}

/// Literal use-case record discriminant.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub enum CatalogueUseCaseKind {
    /// The use-case kind.
    #[serde(rename = "use-case")]
    Value,
}

/// Public use-case entry.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueUseCase {
    /// Literal entry kind.
    pub kind: CatalogueUseCaseKind,
    /// Common entry metadata.
    #[serde(flatten)]
    pub entry: CatalogueEntry,
    /// Content id of the entry detail file.
    pub detail_id: String,
    /// Ordered screen steps.
    pub steps: Vec<UseCaseStep>,
}

/// Every public current entry kind, as one union. The type exists only for the generated
/// TypeScript union: Rust code reads the list of each kind in `CatalogueReadModel`.
#[derive(TS)]
#[ts(untagged)]
pub enum CatalogueRecord {
    /// Screen, including screen variants.
    Screen(CatalogueScreen),
    /// Registered component, including component variants.
    Component(CatalogueComponent),
    /// Authored HTML page.
    Page(CataloguePage),
    /// Markdown document.
    Document(CatalogueDocument),
    /// Ordered journey.
    UseCase(CatalogueUseCase),
}
