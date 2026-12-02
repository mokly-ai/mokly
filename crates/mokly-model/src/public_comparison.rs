//! Match the viewer's ready component and per-view eligibility contract.

use crate::public_index::CatalogueReadModel;
use crate::public_metadata::{ChangeKind, ComparisonSelection};
use crate::public_records::{CatalogueComponentFields, CatalogueVisual, RemovedCatalogueRecord};
use crate::public_validation::invalid;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

pub(crate) fn validate(index: &CatalogueReadModel) -> Result<(), ReadError> {
    for entry in &index.screens {
        views(&entry.fields().visual, false)?;
    }
    for entry in &index.components {
        component(entry.fields())?;
    }
    for removed in &index.removed_entries {
        match &removed.entry {
            RemovedCatalogueRecord::Screen(entry) => views(&entry.fields.visual, false)?,
            RemovedCatalogueRecord::Component(entry) => component(&entry.fields)?,
            _ => {}
        }
    }
    Ok(())
}

fn component(entry: &CatalogueComponentFields) -> Result<(), ReadError> {
    if let ComparisonSelection::Ready { kind, eligible } = entry.comparison
        && eligible != matches!(kind, ChangeKind::Changed | ChangeKind::Removed)
    {
        return Err(invalid(ContractViolation::ComponentComparisonEligibility));
    }
    views(&entry.visual, true)
}

fn views(visual: &CatalogueVisual, component: bool) -> Result<(), ReadError> {
    for view in &visual.views {
        if let ComparisonSelection::Ready { kind, eligible } = view.comparison
            && eligible
                != (kind == ChangeKind::Changed || (component && kind == ChangeKind::Removed))
        {
            return Err(invalid(ContractViolation::ComparisonEligibility));
        }
    }
    Ok(())
}
