//! Bounded detail records prove reuse across publication kinds and revisions.

use std::collections::BTreeMap;
use std::iter;
use std::sync::Arc;

use mokly_model::public_detail::{EntryDetail, Workspace};

use crate::backend::Documents;
use crate::detail_encoding::DetailEncoder;
use crate::detail_family::{Family, Layout};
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
    members: Family,
    file: RevisionFile,
}

impl RecentDetails {
    pub(crate) fn retain_paths(&mut self, layout: &Layout) {
        self.records.retain(|path, _| layout.contains_key(path));
    }

    pub(crate) fn publish(
        &mut self,
        kind: PublicationKind,
        members: &mut Family,
        adjacent: Option<(&Family, &RevisionFile)>,
        revision: u64,
        encoder: &dyn DetailEncoder,
        documents: &Arc<dyn Documents>,
    ) -> Result<RevisionFile> {
        let path = members
            .first()
            .map(|detail| detail.entry.path.clone())
            .unwrap_or_default();
        let adjacent = adjacent.filter(|(old, _)| same_family(members, old));
        let equal = adjacent.or_else(|| {
            self.records
                .get(&path)
                .into_iter()
                .flatten()
                .flatten()
                .find(|record| same_family(members, &record.members))
                .map(|record| (&record.members, &record.file))
        });
        let file = if let Some((old, file)) = equal {
            let unchanged_rebuild = matches!(kind, PublicationKind::Rebuild) && adjacent.is_some();
            if unchanged_rebuild || old.iter().all(|entry| entry.revision == Some(revision)) {
                members.clone_from(old);
            } else {
                for (detail, old) in members.iter_mut().zip(old) {
                    stamp(detail, revision, Some(&old.detail_id));
                }
            }
            file.clone()
        } else {
            for detail in members.iter_mut() {
                stamp(detail, revision, None);
            }
            encoder.encode(members, documents)?
        };
        self.records.entry(path).or_default()[kind as usize] = Some(PublishedDetail {
            members: members.clone(),
            file: file.clone(),
        });
        Ok(file)
    }

    /// The family and file of one publication kind that `members` can share, in member order:
    /// the record has one member for each of `members`, and `same` holds for each record
    /// member with the family member and the input at its position.
    pub(crate) fn matching<I>(
        &self,
        path: &str,
        kind: PublicationKind,
        members: &Family,
        inputs: impl IntoIterator<Item = I>,
        same: impl Fn(&Arc<EntryDetail>, &Arc<EntryDetail>, I) -> bool,
    ) -> Option<(&Family, &RevisionFile)> {
        let record = self.records.get(path)?[kind as usize].as_ref()?;
        each_member(&record.members, members, inputs, same)
            .then_some((&record.members, &record.file))
    }
}

/// Whether `record` has one member for each of `members`, and `same` holds for each record
/// member with the family member and the input at its position.
fn each_member<I>(
    record: &Family,
    members: &Family,
    inputs: impl IntoIterator<Item = I>,
    same: impl Fn(&Arc<EntryDetail>, &Arc<EntryDetail>, I) -> bool,
) -> bool {
    record.len() == members.len()
        && record
            .iter()
            .zip(members)
            .zip(inputs)
            .all(|((record, member), input)| same(record, member, input))
}

fn stamp(detail: &mut Arc<EntryDetail>, revision: u64, id: Option<&str>) {
    let revision = detail.revision.map(|_| revision);
    if detail.revision == revision && id.is_none_or(|id| detail.detail_id == id) {
        return;
    }
    let detail = Arc::make_mut(detail);
    detail.revision = revision;
    if let Some(id) = id {
        detail.detail_id = id.to_owned();
    }
}

fn same_family(members: &Family, other: &Family) -> bool {
    each_member(other, members, iter::repeat(()), |other, member, ()| {
        Arc::ptr_eq(member, other) || equivalent(member, other)
    })
}

/// Compare every field except identity values, while retaining revision presence.
pub(crate) fn equivalent(detail: &EntryDetail, other: &EntryDetail) -> bool {
    equivalent_with(detail, detail.workspace.as_ref(), other)
}

/// Compare `detail` with `workspace` in place of its own, as `equivalent` compares.
pub(crate) fn equivalent_with(
    detail: &EntryDetail,
    workspace: Option<&Workspace>,
    other: &EntryDetail,
) -> bool {
    let EntryDetail {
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
