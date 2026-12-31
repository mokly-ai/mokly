//! Match the viewer's ready component and per-view eligibility contract.

use crate::axes::{EntryKind, Viewport};
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::{ChangeKind, ComparisonSelection};
use crate::public_records::{CatalogueComponentFields, CatalogueVisual, RemovedCatalogueRecord};
use crate::public_validation::invalid;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

impl ChangeKind {
    /// Whether this view's change can be compared on the entry's canvas.
    pub fn view_comparison_eligible(
        self,
        entry_kind: EntryKind,
        viewport: Option<Viewport>,
    ) -> bool {
        match (entry_kind, viewport) {
            (EntryKind::Screen, _) => self == Self::Changed,
            (EntryKind::Component, Some(Viewport::Desktop)) => {
                matches!(self, Self::Changed | Self::Removed)
            }
            _ => false,
        }
    }
}

impl<L> CatalogueComponentFields<L> {
    /// Whether any of the component's views has a ready, eligible comparison.
    pub fn has_eligible_comparison_view(&self) -> bool {
        self.visual.views.iter().any(|view| {
            matches!(
                view.comparison,
                ComparisonSelection::Ready { eligible: true, .. }
            )
        })
    }
}

pub(crate) fn validate(index: &CatalogueReadModel) -> Result<(), ReadError> {
    for entry in &index.screens {
        views(&entry.fields().visual, EntryKind::Screen)?;
    }
    for entry in &index.components {
        component(entry.fields())?;
    }
    for removed in &index.removed_entries {
        match &removed.entry {
            RemovedCatalogueRecord::Screen(entry) => {
                views(&entry.fields.visual, EntryKind::Screen)?
            }
            RemovedCatalogueRecord::Component(entry) => component(&entry.fields)?,
            _ => {}
        }
    }
    Ok(())
}

fn component<L>(entry: &CatalogueComponentFields<L>) -> Result<(), ReadError> {
    if let ComparisonSelection::Ready { kind, eligible } = entry.comparison
        && (eligible != entry.has_eligible_comparison_view()
            || (eligible && !matches!(kind, ChangeKind::Changed | ChangeKind::Removed)))
    {
        return Err(invalid(ContractViolation::ComponentComparisonEligibility));
    }
    views(&entry.visual, EntryKind::Component)
}

fn views<L>(visual: &CatalogueVisual<L>, entry_kind: EntryKind) -> Result<(), ReadError> {
    for view in &visual.views {
        if let ComparisonSelection::Ready { kind, eligible } = view.comparison
            && eligible != kind.view_comparison_eligible(entry_kind, Some(view.viewport))
        {
            return Err(invalid(ContractViolation::ComparisonEligibility));
        }
    }
    Ok(())
}
