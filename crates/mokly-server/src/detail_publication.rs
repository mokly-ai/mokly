//! Bounded detail records prove reuse across publication kinds and revisions.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::public_detail::{EntryDetailV5, Workspace};

use crate::detail_encoding::DetailEncoder;
use crate::error::Result;
use crate::revision_file::RevisionFile;

/// Shared detail values and byte slices, with four fixed slots for each current path.
/// This value owns no snapshots, generations, backends, or publication history.
#[derive(Clone, Default)]
pub struct RecentDetails {
    records: BTreeMap<String, [Option<PublishedDetail>; 4]>,
}

#[derive(Clone, Copy)]
pub(crate) enum PublicationKind {
    Rebuild,
    Usage,
    ChangesStatus,
    ChangesEvidence,
}

#[derive(Clone)]
struct PublishedDetail {
    detail: Arc<EntryDetailV5>,
    file: RevisionFile,
}

impl RecentDetails {
    pub(crate) fn retain_paths(&mut self, paths: &BTreeMap<String, EntryDetailV5>) {
        self.records.retain(|path, _| paths.contains_key(path));
    }

    pub(crate) fn publish(
        &mut self,
        kind: PublicationKind,
        detail: &mut Arc<EntryDetailV5>,
        adjacent: Option<(&Arc<EntryDetailV5>, &RevisionFile)>,
        encoder: &dyn DetailEncoder,
    ) -> Result<RevisionFile> {
        let equal = adjacent
            .filter(|(old, _)| equivalent(detail, old))
            .or_else(|| {
                self.records
                    .get(&detail.entry.path)
                    .into_iter()
                    .flatten()
                    .flatten()
                    .find(|record| equivalent(detail, &record.detail))
                    .map(|record| (&record.detail, &record.file))
            });
        let file = if let Some((old, file)) = equal {
            if detail.detail_id != old.detail_id {
                Arc::make_mut(detail).detail_id = old.detail_id.clone();
            }
            file.clone()
        } else {
            encoder.encode(Arc::make_mut(detail))?
        };
        if let Some((old, _)) = adjacent
            && *detail == *old
        {
            *detail = old.clone();
        }
        self.keep(kind, detail, &file);
        Ok(file)
    }

    /// The record of one publication kind for a path.
    pub(crate) fn record(
        &self,
        path: &str,
        kind: PublicationKind,
    ) -> Option<(&Arc<EntryDetailV5>, &RevisionFile)> {
        let record = self.records.get(path)?[kind as usize].as_ref()?;
        Some((&record.detail, &record.file))
    }

    fn keep(&mut self, kind: PublicationKind, detail: &Arc<EntryDetailV5>, file: &RevisionFile) {
        let path = detail.entry.path.clone();
        self.records.entry(path).or_default()[kind as usize] = Some(PublishedDetail {
            detail: detail.clone(),
            file: file.clone(),
        });
    }
}

/// Compare every field except identity values, while retaining revision presence.
pub(crate) fn equivalent(detail: &EntryDetailV5, other: &EntryDetailV5) -> bool {
    equivalent_with(detail, detail.workspace.as_ref(), other)
}

/// Compare `detail` with `workspace` in place of its own, as `equivalent` compares.
pub(crate) fn equivalent_with(
    detail: &EntryDetailV5,
    workspace: Option<&Workspace>,
    other: &EntryDetailV5,
) -> bool {
    let EntryDetailV5 {
        schema_version,
        identity,
        detail_id: _,
        revision,
        entry,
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
        workspace: _,
    } = detail;
    *schema_version == other.schema_version
        && identity == &other.identity
        && revision.is_some() == other.revision.is_some()
        && entry == &other.entry
        && details == &other.details
        && reasons == &other.reasons
        && before == &other.before
        && views == &other.views
        && props == &other.props
        && prop_schema == &other.prop_schema
        && controls == &other.controls
        && control_order == &other.control_order
        && document_key == &other.document_key
        && document_keys == &other.document_keys
        && resource_evidence == &other.resource_evidence
        && workspace == other.workspace.as_ref()
}
