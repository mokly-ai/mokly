//! Borrowed head, member and view fields, so in-memory details and read files share each rule.

use std::collections::BTreeMap;

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::controls::ComponentControl;
use crate::detail_entry_read::EntryRead;
use crate::evidence::ViewEvidence;
use crate::prop_schema::PropSchema;
use crate::public_detail::{DetailView, DocumentKey, EntryDetail, InputChange, UsageRow};
use crate::public_detail_file::DetailFile;
use crate::public_metadata::CatalogueIdentity;
use crate::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use crate::wire_props::ComponentWireProps;

/// The fields that a file holds once in its head.
pub(crate) struct HeadFields<'a> {
    pub(crate) identity: &'a CatalogueIdentity,
    pub(crate) detail_id: &'a str,
    pub(crate) revision: Option<u64>,
    pub(crate) snapshot_id: Option<&'a str>,
    pub(crate) kind: EntryKind,
    pub(crate) path: &'a str,
    pub(crate) prop_schema: Option<&'a PropSchema>,
    pub(crate) controls: Option<&'a BTreeMap<String, ComponentControl>>,
    pub(crate) control_order: Option<&'a [String]>,
    pub(crate) workspace: bool,
    pub(crate) used_by: Option<&'a [UsageRow]>,
    pub(crate) affected: Option<&'a [UsageRow]>,
}

impl<'a> HeadFields<'a> {
    /// The head fields of an in-memory detail.
    pub(crate) fn of_detail(detail: &'a EntryDetail) -> Self {
        let workspace = detail.workspace.as_ref();
        Self {
            identity: &detail.identity,
            detail_id: &detail.detail_id,
            revision: detail.revision,
            snapshot_id: detail.entry.snapshot_id.as_deref(),
            kind: detail.entry.kind,
            path: &detail.entry.path,
            prop_schema: detail.prop_schema.as_ref(),
            controls: detail.controls.as_ref(),
            control_order: detail.control_order.as_deref(),
            workspace: workspace.is_some(),
            used_by: workspace.and_then(|workspace| workspace.used_by.as_deref()),
            affected: workspace.and_then(|workspace| workspace.affected.as_deref()),
        }
    }

    /// The head of a decoded file, as its first entry owns it.
    pub(crate) fn of_file(
        file: &'a DetailFile,
        revision: Option<u64>,
        snapshot_id: Option<&'a str>,
    ) -> Self {
        Self {
            identity: &file.identity,
            detail_id: &file.detail_id,
            revision,
            snapshot_id,
            kind: file.kind,
            path: &file.path,
            prop_schema: file.prop_schema.as_ref(),
            controls: file.controls.as_ref(),
            control_order: file.control_order.as_deref(),
            workspace: file
                .entries
                .first()
                .is_some_and(|entry| entry.workspace.is_some()),
            used_by: file.used_by.as_deref(),
            affected: file.affected.as_deref(),
        }
    }
}

/// The fields of one entry, with the presence of the head fields that it owns.
pub(crate) struct MemberFields<'a> {
    pub(crate) path: &'a str,
    pub(crate) kind: EntryKind,
    pub(crate) detail_id: &'a str,
    pub(crate) current: bool,
    pub(crate) reasons: Option<&'a [EntryChangeReason]>,
    pub(crate) before: Option<&'a ReviewEntryAddress>,
    pub(crate) props: Option<&'a ComponentWireProps>,
    pub(crate) has_schema: bool,
    pub(crate) document_key: Option<&'a str>,
    pub(crate) document_keys: Option<&'a [DocumentKey]>,
    pub(crate) resource_evidence: Option<&'a ViewEvidence>,
    pub(crate) workspace: Option<WorkspaceFields<'a>>,
    pub(crate) views: Vec<ViewFields<'a>>,
}

/// The workspace of one entry, with the presence of its usage lists.
pub(crate) struct WorkspaceFields<'a> {
    pub(crate) used_by: bool,
    pub(crate) affected: bool,
    pub(crate) input_changes: &'a [InputChange],
}

/// The fields of one view apart from its usage.
pub(crate) struct ViewFields<'a> {
    pub(crate) viewport: Viewport,
    pub(crate) color_scheme: ColorScheme,
    pub(crate) document_key: &'a str,
    pub(crate) state: Option<ReviewState>,
    pub(crate) ignored_ids: Option<&'a [String]>,
    pub(crate) resource_evidence: Option<&'a ViewEvidence>,
}

impl<'a> MemberFields<'a> {
    /// The member fields of an in-memory detail.
    pub(crate) fn of_detail(detail: &'a EntryDetail) -> Self {
        Self {
            path: &detail.entry.path,
            kind: detail.entry.kind,
            detail_id: &detail.detail_id,
            current: detail.revision.is_some(),
            reasons: detail.reasons.as_deref(),
            before: detail.before.as_ref(),
            props: detail.props.as_ref(),
            has_schema: detail.prop_schema.is_some(),
            document_key: detail.document_key.as_deref(),
            document_keys: detail.document_keys.as_deref(),
            resource_evidence: detail.resource_evidence.as_ref(),
            workspace: detail.workspace.as_ref().map(|workspace| WorkspaceFields {
                used_by: workspace.used_by.is_some(),
                affected: workspace.affected.is_some(),
                input_changes: &workspace.input_changes,
            }),
            views: detail.views.iter().map(ViewFields::of_detail).collect(),
        }
    }

    /// The member fields of one entry of a read file.
    pub(crate) fn of_entry(file_detail_id: &'a str, current: bool, entry: &EntryRead<'a>) -> Self {
        Self {
            path: entry.path(),
            kind: entry.kind(),
            detail_id: file_detail_id,
            current,
            reasons: entry.reasons(),
            before: entry.before(),
            props: entry.props(),
            has_schema: entry.prop_schema().is_some(),
            document_key: entry.document_key(),
            document_keys: entry.document_keys(),
            resource_evidence: entry.resource_evidence(),
            workspace: entry.workspace().map(|workspace| WorkspaceFields {
                used_by: entry.used_by().is_some(),
                affected: entry.affected().is_some(),
                input_changes: &workspace.input_changes,
            }),
            views: entry
                .views()
                .map(|view| ViewFields {
                    viewport: view.viewport(),
                    color_scheme: view.color_scheme(),
                    document_key: view.document_key(),
                    state: view.state(),
                    ignored_ids: view.ignored_ids(),
                    resource_evidence: view.resource_evidence(),
                })
                .collect(),
        }
    }
}

impl<'a> ViewFields<'a> {
    fn of_detail(view: &'a DetailView) -> Self {
        Self {
            viewport: view.viewport,
            color_scheme: view.color_scheme,
            document_key: &view.document_key,
            state: view.state,
            ignored_ids: view.ignored_ids.as_deref(),
            resource_evidence: view.resource_evidence.as_ref(),
        }
    }
}
