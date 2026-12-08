//! Shared canonical detail encoder for static output and Serve.

use std::ops::Range;

use thiserror::Error;

use crate::canonical;
use crate::detail_placement::{family_paths_valid, owns_head_fields, visual};
use crate::detail_slot;
use crate::detail_table::TableWriter;
use crate::error::ModelError;
use crate::output::validation::{FILE_LIMIT, digest};
use crate::public_detail::{DetailView, EntryDetail, Workspace};
use crate::public_detail_file::{
    DetailFile, DetailFileEntry, DetailFileView, DetailFileWorkspace, EntryDetailV5,
    FamilyDetailFile, HistoricalDetailFile,
};
use crate::versions::ENTRY_DETAIL;

/// Whether a family above the output file limit can be delivered.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum FamilyOutput {
    /// Export files must fit the file limit.
    Build,
    /// Serve warns and can still deliver the file.
    Serve,
}

/// A family file exceeds half of the export file limit.
pub const FAMILY_SIZE_WARNING: &str =
    "Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.";

/// Canonical bytes and their content identity.
#[derive(Debug)]
pub struct EncodedDetail {
    /// Lowercase SHA-256 of the canonical identity preimage.
    pub detail_id: String,
    /// Final JSON, with a trailing LF.
    pub bytes: Vec<u8>,
    /// Byte range of the final revision number on a current family.
    pub revision_range: Option<Range<usize>>,
}

/// Invalid writer inputs or encoding failure.
#[derive(Debug, Error)]
pub enum EncodeError {
    /// A build family exceeds the export limit.
    #[error(
        "Family {path:?} exceeds the 64 MiB detail file limit. Move variants to another entry, or pass less nested data."
    )]
    TooLarge {
        /// Path of the family parent.
        path: String,
    },
    /// Typed detail fields cannot be represented without data loss.
    #[error("[mokly-model/internal] Cannot encode detail {path:?}: {reason}.")]
    Placement {
        /// Path of the file's head.
        path: String,
        /// Rule violated by the input members.
        reason: &'static str,
    },
    /// Canonical JSON serialization failed.
    #[error("[mokly-model/detail] {0}")]
    Model(#[source] Box<ModelError>),
    /// Canonical JSON did not contain the expected identity fields.
    #[error("[mokly-model/internal] Canonical detail lacks the expected identity slots")]
    Slots,
    /// Reading the identity slots failed.
    #[error("[mokly-model/internal] Cannot read canonical detail identity slots: {0}")]
    Json(#[from] serde_json::Error),
}

impl From<ModelError> for EncodeError {
    fn from(source: ModelError) -> Self {
        Self::Model(Box::new(source))
    }
}

/// Encode a current family in parent-first authored order. Report its parent path when large.
pub fn family(
    details: &[&EntryDetail],
    output: FamilyOutput,
    warn: &dyn Fn(&str),
) -> Result<EncodedDetail, EncodeError> {
    let Some(parent) = details.first() else {
        return Err(placement("", "family has no parent"));
    };
    let path = &parent.entry.path;
    let revision = parent
        .revision
        .ok_or_else(|| placement(path, "family has no revision"))?;
    if details
        .iter()
        .any(|detail| detail.entry.snapshot_id.is_some())
    {
        return Err(placement(path, "family has a historical member"));
    }
    let file = project(parent, details, false)?;
    let encoded = encode(
        &EntryDetailV5::Current(FamilyDetailFile { revision, file }),
        Some(revision),
    )?;
    if encoded.bytes.len() > FILE_LIMIT / 2 {
        warn(path);
    }
    if output == FamilyOutput::Build && encoded.bytes.len() > FILE_LIMIT {
        return Err(EncodeError::TooLarge { path: path.clone() });
    }
    Ok(encoded)
}

/// Encode a removed entry without a publication revision.
pub fn historical(detail: &EntryDetail) -> Result<EncodedDetail, EncodeError> {
    let path = &detail.entry.path;
    let (None, Some(snapshot_id)) = (detail.revision, detail.entry.snapshot_id.clone()) else {
        return Err(placement(
            path,
            "historical detail requires only a snapshot id",
        ));
    };
    let file = project(detail, &[detail], true)?;
    encode(
        &EntryDetailV5::Historical(HistoricalDetailFile { snapshot_id, file }),
        None,
    )
}

fn encode(file: &EntryDetailV5, revision: Option<u64>) -> Result<EncodedDetail, EncodeError> {
    let text = canonical::detail_preimage(file)?;
    let detail_id = digest(text.as_bytes());
    let (id_slot, mut revision_range) = detail_slot::ranges(&text)?;
    let mut bytes = text.into_bytes();
    bytes[id_slot].copy_from_slice(detail_id.as_bytes());
    if let (Some(slot), Some(revision)) = (&mut revision_range, revision)
        && revision != 0
    {
        let value = revision.to_string();
        bytes.splice(slot.clone(), value.bytes());
        slot.end = slot.start + value.len();
    }
    Ok(EncodedDetail {
        detail_id,
        bytes,
        revision_range,
    })
}

fn project(
    parent: &EntryDetail,
    details: &[&EntryDetail],
    historical: bool,
) -> Result<DetailFile, EncodeError> {
    let path = &parent.entry.path;
    let kind = parent.entry.kind;
    if !family_paths_valid(
        path,
        kind,
        historical,
        details.iter().map(|detail| detail.entry.path.as_str()),
    ) {
        return Err(placement(path, "invalid detail member paths"));
    }
    let used_by = parent
        .workspace
        .as_ref()
        .and_then(|workspace| workspace.used_by.as_ref());
    let affected = parent
        .workspace
        .as_ref()
        .and_then(|workspace| workspace.affected.as_ref());
    let settled = parent.workspace.is_some();
    if used_by.is_some() != settled || affected.is_some() != settled || (settled && !visual(kind)) {
        return Err(placement(
            path,
            "family usage lists are misplaced or incomplete",
        ));
    }
    let mut table = TableWriter::default();
    let mut entries = Vec::with_capacity(details.len());
    for (position, detail) in details.iter().enumerate() {
        if detail.schema_version != ENTRY_DETAIL
            || detail.identity != parent.identity
            || detail.entry.kind != kind
            || detail.revision != parent.revision
        {
            return Err(placement(
                path,
                "member identity, kind or revision differs from its family",
            ));
        }
        let owns_fields = owns_head_fields(kind, position);
        if detail.prop_schema.as_ref() != parent.prop_schema.as_ref().filter(|_| owns_fields)
            || detail.controls.as_ref() != parent.controls.as_ref().filter(|_| owns_fields)
            || detail.control_order.as_ref()
                != parent.control_order.as_ref().filter(|_| owns_fields)
            || owns_fields != detail.prop_schema.is_some()
            || owns_fields != detail.controls.is_some()
            || owns_fields != detail.control_order.is_some()
        {
            return Err(placement(
                path,
                "member schema or controls are misplaced or differ from its family",
            ));
        }
        let workspace = detail.workspace.as_ref();
        let member_used_by = workspace.and_then(|workspace| workspace.used_by.as_ref());
        let member_affected = workspace.and_then(|workspace| workspace.affected.as_ref());
        if workspace.is_some() != settled
            || member_used_by != used_by.filter(|_| owns_fields)
            || member_affected != affected.filter(|_| owns_fields)
        {
            return Err(placement(
                path,
                "member usage lists are misplaced or differ from its family",
            ));
        }
        entries.push(entry(detail, &mut table));
    }
    let Some(records) = table.into_records() else {
        return Err(placement(
            path,
            "a usage record names a key that no record of the family holds",
        ));
    };
    Ok(DetailFile {
        schema_version: ENTRY_DETAIL,
        identity: parent.identity.clone(),
        detail_id: parent.detail_id.clone(),
        path: path.clone(),
        kind,
        prop_schema: parent.prop_schema.clone(),
        controls: parent.controls.clone(),
        control_order: parent.control_order.clone(),
        used_by: used_by.cloned(),
        affected: affected.cloned(),
        records,
        entries,
    })
}

fn entry<'a>(detail: &'a EntryDetail, table: &mut TableWriter<'a>) -> DetailFileEntry {
    DetailFileEntry {
        path: detail.entry.path.clone(),
        details: detail.details.clone(),
        reasons: detail.reasons.clone(),
        before: detail.before.clone(),
        views: detail
            .views
            .iter()
            .map(|view| file_view(view, table))
            .collect(),
        props: detail.props.clone(),
        document_key: detail.document_key.clone(),
        document_keys: detail.document_keys.clone(),
        resource_evidence: detail.resource_evidence.clone(),
        workspace: detail.workspace.as_ref().map(
            |Workspace {
                 comparison_eligible,
                 used_by: _,
                 affected: _,
                 related_components,
                 input_changes,
             }| DetailFileWorkspace {
                comparison_eligible: *comparison_eligible,
                related_components: related_components.clone(),
                input_changes: input_changes.clone(),
            },
        ),
    }
}

fn file_view<'a>(view: &'a DetailView, table: &mut TableWriter<'a>) -> DetailFileView {
    DetailFileView {
        viewport: view.viewport,
        color_scheme: view.color_scheme,
        document_key: view.document_key.clone(),
        usage: table.usage(&view.usage),
        state: view.state,
        ignored_ids: view.ignored_ids.clone(),
        resource_evidence: view.resource_evidence.clone(),
        same_document: view.same_document.clone(),
    }
}

fn placement(path: &str, reason: &'static str) -> EncodeError {
    EncodeError::Placement {
        path: path.to_owned(),
        reason,
    }
}
