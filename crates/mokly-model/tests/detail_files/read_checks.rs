//! What a reader gives for in-memory family members, and a whole-file check of a read file.

use mokly_model::detail_read::DetailFileRead;
use mokly_model::detail_records::TableInstance;
use mokly_model::detail_usage_read::{UsageRead, ViewInstance};
use mokly_model::public_detail::{EntryDetail, UsageRow};
use mokly_model::usage::CatalogueUsage;

/// The table records that a reader keeps for the instances of an in-memory usage: the fields
/// of each record without `order` and `source`, in the same order.
pub(crate) fn table_records(usage: &CatalogueUsage) -> Vec<TableInstance> {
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
pub(crate) fn expected_read<'a>(
    usage: &'a CatalogueUsage,
    records: &'a [TableInstance],
) -> UsageRead<'a> {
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

/// Check every head field of a read family file, and every field of each entry and view,
/// against the in-memory members that the file encodes, parent first.
pub(crate) fn assert_reads_as(file: &DetailFileRead, members: &[&EntryDetail]) {
    let parent = members[0];
    assert_eq!(
        (
            file.path(),
            file.kind(),
            file.prop_schema(),
            file.controls(),
            file.control_order(),
            (file.used_by(), file.affected()),
        ),
        (
            parent.entry.path.as_str(),
            parent.entry.kind,
            parent.prop_schema.as_ref(),
            parent.controls.as_ref(),
            parent.control_order.as_deref(),
            member_usage_lists(parent),
        ),
        "head"
    );
    assert_eq!(file.entries().len(), members.len(), "entries");
    for (entry, member) in file.entries().zip(members) {
        let path = member.entry.path.as_str();
        assert_eq!(
            (
                file.schema_version(),
                file.identity(),
                file.detail_id(),
                file.revision(),
                file.snapshot_id(),
                entry.kind(),
            ),
            (
                member.schema_version,
                &member.identity,
                member.detail_id.as_str(),
                member.revision,
                member.entry.snapshot_id.as_deref(),
                member.entry.kind,
            ),
            "{path}: head fields of the member"
        );
        assert_eq!(
            (
                entry.path(),
                entry.details(),
                entry.reasons(),
                entry.before(),
                entry.props(),
            ),
            (
                path,
                &member.details,
                member.reasons.as_deref(),
                member.before.as_ref(),
                member.props.as_ref(),
            ),
            "{path}: entry fields"
        );
        assert_eq!(
            (
                entry.prop_schema(),
                entry.controls(),
                entry.control_order(),
                entry.document_key(),
                entry.document_keys(),
                entry.resource_evidence(),
            ),
            (
                member.prop_schema.as_ref(),
                member.controls.as_ref(),
                member.control_order.as_deref(),
                member.document_key.as_deref(),
                member.document_keys.as_deref(),
                member.resource_evidence.as_ref(),
            ),
            "{path}: schema and document fields"
        );
        assert_eq!(
            entry.workspace().map(|workspace| (
                workspace.comparison_eligible,
                (entry.used_by(), entry.affected()),
                &workspace.related_components,
                &workspace.input_changes,
            )),
            member.workspace.as_ref().map(|workspace| (
                workspace.comparison_eligible,
                member_usage_lists(member),
                &workspace.related_components,
                &workspace.input_changes,
            )),
            "{path}: workspace"
        );
        assert_eq!(entry.views().len(), member.views.len(), "{path}: views");
        for (position, (view, expected)) in entry.views().zip(&member.views).enumerate() {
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
                "{path}: view {position}"
            );
        }
    }
}

/// The current and affected consumer rows that an in-memory member holds in its workspace.
fn member_usage_lists(member: &EntryDetail) -> (Option<&[UsageRow]>, Option<&[UsageRow]>) {
    let workspace = member.workspace.as_ref();
    (
        workspace.and_then(|workspace| workspace.used_by.as_deref()),
        workspace.and_then(|workspace| workspace.affected.as_deref()),
    )
}
