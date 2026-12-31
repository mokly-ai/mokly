//! What a reader gives for in-memory family members, and a whole-file check of a read file.
//!
//! Two tests use this file: the family round trip in `round_trip_tests.rs` of this test crate,
//! and the Serve slot test in `crates/mokly-server/src/_tests_/publication_sequence/slot_tests.rs`,
//! which includes this file with `#[path]`.
//!
//! The checks destructure each member, its entry, its workspace, each view and each instance
//! record with every field named. A new field of one of these types then stops this file from
//! compiling until a check compares the field.

use mokly_model::detail_read::DetailFileRead;
use mokly_model::detail_records::TableInstance;
use mokly_model::detail_usage_read::{UsageRead, ViewInstance};
use mokly_model::public_detail::{DetailEntry, DetailView, EntryDetail, UsageRow, Workspace};
use mokly_model::usage::{CatalogueUsage, ComponentInstanceRecord};

/// The table records that a reader keeps for the instances of an in-memory usage: the fields
/// of each record without `order` and `source`, in the same order. `expected_read` compares
/// the order, and no file holds the source.
pub(crate) fn table_records(usage: &CatalogueUsage) -> Vec<TableInstance> {
    let CatalogueUsage::Ready { instances, .. } = usage else {
        return Vec::new();
    };
    instances
        .iter()
        .map(
            |ComponentInstanceRecord {
                 key,
                 id,
                 component_id,
                 owner,
                 slot_key,
                 order: _,
                 props,
                 props_key,
                 source: _,
             }| TableInstance {
                key: key.clone(),
                id: id.clone(),
                component_id: component_id.clone(),
                owner: owner.clone(),
                slot_key: slot_key.clone(),
                props: props.clone(),
                props_key: props_key.clone(),
            },
        )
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
        let EntryDetail {
            schema_version,
            identity,
            detail_id,
            revision,
            entry:
                DetailEntry {
                    path,
                    kind,
                    snapshot_id,
                },
            details,
            reasons,
            before,
            views,
            props,
            prop_schema,
            controls,
            control_order,
            document_key,
            document_keys,
            resource_evidence,
            workspace,
        } = member;
        let path = path.as_str();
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
                *schema_version,
                identity,
                detail_id.as_str(),
                *revision,
                snapshot_id.as_deref(),
                *kind,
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
                details,
                reasons.as_deref(),
                before.as_ref(),
                props.as_ref(),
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
                prop_schema.as_ref(),
                controls.as_ref(),
                control_order.as_deref(),
                document_key.as_deref(),
                document_keys.as_deref(),
                resource_evidence.as_ref(),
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
            workspace.as_ref().map(
                |Workspace {
                     comparison_eligible,
                     used_by,
                     affected,
                     related_components,
                     input_changes,
                 }| (
                    *comparison_eligible,
                    (used_by.as_deref(), affected.as_deref()),
                    related_components,
                    input_changes,
                )
            ),
            "{path}: workspace"
        );
        assert_eq!(entry.views().len(), views.len(), "{path}: views");
        for (position, (view, expected)) in entry.views().zip(views).enumerate() {
            let DetailView {
                viewport,
                color_scheme,
                document_key,
                usage,
                state,
                ignored_ids,
                resource_evidence,
                same_document,
                live,
            } = expected;
            let records = table_records(usage);
            assert_eq!(
                (
                    view.viewport(),
                    view.color_scheme(),
                    view.document_key(),
                    view.state(),
                    view.ignored_ids(),
                    view.resource_evidence(),
                    view.same_document(),
                    view.live(),
                    view.usage(),
                ),
                (
                    *viewport,
                    *color_scheme,
                    document_key.as_str(),
                    *state,
                    ignored_ids.as_deref(),
                    resource_evidence.as_ref(),
                    same_document.is_some(),
                    live.is_some(),
                    expected_read(usage, &records),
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
