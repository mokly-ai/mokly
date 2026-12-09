//! Expand a read detail file into in-memory entry details, for tests only.
//!
//! Only the tests of this crate and the `test-support` feature compile this module.

use crate::detail_entry_read::{EntryRead, ViewRead};
use crate::detail_read::DetailFileRead;
use crate::detail_usage_read::UsageRead;
use crate::public_detail::{DetailEntry, DetailView, EntryDetail, Workspace};
use crate::public_index::True;
use crate::usage::CatalogueUsage;

/// Copy a read file into one `EntryDetail` for each entry, in file order.
///
/// It copies the head into every entry that owns it, a component variant's own controls into
/// its entry, and each record into every view that names it, so memory grows with the
/// references of the file. Product code never calls it; it reads the records of a view
/// through `ViewRead::usage`.
pub fn expand(file: &DetailFileRead) -> Vec<EntryDetail> {
    file.entries().map(|entry| detail(file, &entry)).collect()
}

fn detail(file: &DetailFileRead, entry: &EntryRead<'_>) -> EntryDetail {
    EntryDetail {
        schema_version: file.schema_version(),
        identity: file.identity().clone(),
        detail_id: file.detail_id().to_owned(),
        revision: file.revision(),
        entry: DetailEntry {
            path: entry.path().to_owned(),
            kind: entry.kind(),
            snapshot_id: file.snapshot_id().map(str::to_owned),
        },
        details: entry.details().clone(),
        reasons: entry.reasons().map(<[_]>::to_vec),
        before: entry.before().cloned(),
        views: entry.views().map(|view| self::view(&view)).collect(),
        props: entry.props().cloned(),
        prop_schema: entry.prop_schema().cloned(),
        controls: entry.controls().or(entry.own_controls()).cloned(),
        control_order: entry.control_order().map(<[_]>::to_vec),
        document_key: entry.document_key().map(str::to_owned),
        document_keys: entry.document_keys().map(<[_]>::to_vec),
        resource_evidence: entry.resource_evidence().cloned(),
        workspace: entry.workspace().map(|workspace| Workspace {
            comparison_eligible: workspace.comparison_eligible,
            used_by: entry.used_by().map(<[_]>::to_vec),
            affected: entry.affected().map(<[_]>::to_vec),
            related_components: workspace.related_components.clone(),
            input_changes: workspace.input_changes.clone(),
        }),
    }
}

fn view(view: &ViewRead<'_>) -> DetailView {
    DetailView {
        viewport: view.viewport(),
        color_scheme: view.color_scheme(),
        document_key: view.document_key().to_owned(),
        usage: match view.usage() {
            UsageRead::Pending => CatalogueUsage::Pending,
            UsageRead::Unavailable => CatalogueUsage::Unavailable,
            UsageRead::Ready {
                instances,
                slots,
                ranges,
            } => CatalogueUsage::Ready {
                instances: instances
                    .iter()
                    .map(|instance| instance.to_record())
                    .collect(),
                slots: slots.into_iter().cloned().collect(),
                ranges: ranges.into_iter().cloned().collect(),
            },
        },
        state: view.state(),
        ignored_ids: view.ignored_ids().map(<[_]>::to_vec),
        resource_evidence: view.resource_evidence().cloned(),
        same_document: view.same_document().then_some(True),
    }
}
