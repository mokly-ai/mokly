//! A whole-entry check of a read detail file against the in-memory member that it encodes.

use mokly_model::detail_read::DetailFileRead;
use mokly_model::detail_records::TableInstance;
use mokly_model::detail_usage_read::{UsageRead, ViewInstance};
use mokly_model::public_detail::{EntryDetail, UsageRow};
use mokly_model::usage::CatalogueUsage;

/// Check that a read file holds one entry whose every head, entry and view field equals the
/// in-memory `detail`.
pub(super) fn assert_reads_as(file: &DetailFileRead, detail: &EntryDetail) {
    let workspace = detail.workspace.as_ref();
    let lists: (Option<&[UsageRow]>, Option<&[UsageRow]>) = (
        workspace.and_then(|workspace| workspace.used_by.as_deref()),
        workspace.and_then(|workspace| workspace.affected.as_deref()),
    );
    assert_eq!(
        (
            file.schema_version(),
            file.identity(),
            file.detail_id(),
            file.revision(),
            file.snapshot_id(),
            file.kind(),
            file.path(),
            (file.used_by(), file.affected()),
        ),
        (
            detail.schema_version,
            &detail.identity,
            detail.detail_id.as_str(),
            detail.revision,
            detail.entry.snapshot_id.as_deref(),
            detail.entry.kind,
            detail.entry.path.as_str(),
            lists,
        ),
        "head"
    );
    let entries: Vec<_> = file.entries().collect();
    assert_eq!(entries.len(), 1, "entries");
    let entry = &entries[0];
    assert_eq!(
        (
            entry.path(),
            entry.details(),
            entry.reasons(),
            entry.before(),
            entry.props(),
            entry.prop_schema(),
            entry.controls(),
            entry.control_order(),
        ),
        (
            detail.entry.path.as_str(),
            &detail.details,
            detail.reasons.as_deref(),
            detail.before.as_ref(),
            detail.props.as_ref(),
            detail.prop_schema.as_ref(),
            detail.controls.as_ref(),
            detail.control_order.as_deref(),
        ),
        "entry fields"
    );
    assert_eq!(
        (
            entry.document_key(),
            entry.document_keys(),
            entry.resource_evidence(),
            entry.workspace().map(|workspace| (
                workspace.comparison_eligible,
                (entry.used_by(), entry.affected()),
                &workspace.related_components,
                &workspace.input_changes,
            )),
        ),
        (
            detail.document_key.as_deref(),
            detail.document_keys.as_deref(),
            detail.resource_evidence.as_ref(),
            workspace.map(|workspace| (
                workspace.comparison_eligible,
                lists,
                &workspace.related_components,
                &workspace.input_changes,
            )),
        ),
        "document and workspace fields"
    );
    assert_eq!(entry.views().len(), detail.views.len(), "views");
    for (position, (view, expected)) in entry.views().zip(&detail.views).enumerate() {
        let records = table_records(&expected.usage);
        assert_eq!(
            (
                view.viewport(),
                view.color_scheme(),
                view.document_key(),
                view.state(),
                view.ignored_ids(),
                view.resource_evidence(),
                view.same_document(),
                view.usage(),
            ),
            (
                expected.viewport,
                expected.color_scheme,
                expected.document_key.as_str(),
                expected.state,
                expected.ignored_ids.as_deref(),
                expected.resource_evidence.as_ref(),
                expected.same_document.is_some(),
                expected_read(&expected.usage, &records),
            ),
            "view {position}"
        );
    }
}

/// The table records that a reader keeps for the instances of an in-memory usage: the fields
/// of each record without `order` and `source`, in the same order.
fn table_records(usage: &CatalogueUsage) -> Vec<TableInstance> {
    let CatalogueUsage::Ready { instances, .. } = usage else {
        return Vec::new();
    };
    instances
        .iter()
        .map(|record| TableInstance {
            key: record.key.clone(),
            id: record.id.clone(),
            component_id: record.component_id.clone(),
            owner: record.owner.clone(),
            slot_key: record.slot_key.clone(),
            props: record.props.clone(),
            props_key: record.props_key.clone(),
        })
        .collect()
}

/// The read of an in-memory usage. Its instances borrow `records`, which `table_records`
/// gives for the same usage, and keep the order of each record.
fn expected_read<'a>(usage: &'a CatalogueUsage, records: &'a [TableInstance]) -> UsageRead<'a> {
    match usage {
        CatalogueUsage::Pending => UsageRead::Pending,
        CatalogueUsage::Unavailable => UsageRead::Unavailable,
        CatalogueUsage::Ready {
            instances,
            slots,
            ranges,
        } => UsageRead::Ready {
            instances: records
                .iter()
                .zip(instances)
                .map(|(record, instance)| ViewInstance {
                    record,
                    order: instance.order,
                })
                .collect(),
            slots: slots.iter().collect(),
            ranges: ranges.iter().collect(),
        },
    }
}
