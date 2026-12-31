//! Compose shared usage rows, comparison evidence, and workspace projections for Serve.
//! A detail whose inputs equal the record of its publication kind shares that record.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_detail::{EntryEvidence, Evidence};
use mokly_compare::projection_workspace::WorkspaceProjection;
use mokly_model::projection_usage;
use mokly_model::public_detail::{DetailView, EntryDetail, Workspace};
use mokly_model::public_index::CatalogueReadModel;

use crate::comparison_metadata::compared;
use crate::detail_encoding::DetailEncoder;
use crate::detail_family;
use crate::detail_publication::PublicationKind;
use crate::error::{InternalError, Result};
use crate::snapshot::Snapshot;

/// The values that one Changes publication writes into a detail.
struct Inputs<'a> {
    workspace: Option<Workspace>,
    evidence: EntryEvidence<'a>,
}

/// Publish the family files of `next` with its proposed usage. The published details
/// and the files in `next` supply the previous bytes for reuse.
pub(crate) fn apply(
    next: &mut Snapshot,
    published: &BTreeMap<String, Arc<EntryDetail>>,
    encoder: &dyn DetailEncoder,
) -> Result<()> {
    let sources = std::mem::take(&mut next.details);
    let changes = next.changes.clone();
    let kind = if changes.is_some() {
        PublicationKind::ChangesEvidence
    } else {
        PublicationKind::ChangesStatus
    };
    let result = changes.as_ref().map(|accepted| &accepted.result);
    let mut inputs = inputs(&sources, &next.index, result)?;
    let revision = next.index.revision;
    for (path, paths) in detail_family::layout(&next.index) {
        let source = detail_family::members(&paths, &sources)?;
        let projected = paths
            .iter()
            .map(|path| {
                inputs
                    .remove(path)
                    .ok_or_else(|| InternalError::MissingDetail { path: path.clone() })
            })
            .collect::<std::result::Result<Vec<_>, _>>()?;
        let route = detail_family::route(&path);
        let shared = next
            .recent_details
            .matching(
                &path,
                kind,
                &source,
                &projected,
                |record, source, inputs| {
                    builds(record, source, inputs.workspace.as_ref(), &inputs.evidence)
                },
            )
            .map(|(record, file)| (record.clone(), file.clone()));
        let (members, file) = match shared {
            Some(shared) => shared,
            None => {
                let mut members = source
                    .iter()
                    .zip(projected)
                    .map(|(source, inputs)| {
                        Arc::new(rebuilt(source, inputs.workspace, inputs.evidence, revision))
                    })
                    .collect();
                let previous = paths
                    .iter()
                    .map(|path| published.get(path).cloned())
                    .collect::<Option<Vec<_>>>();
                let adjacent = previous.as_ref().zip(next.files.get(&route));
                let file = next.recent_details.publish(
                    kind,
                    &mut members,
                    adjacent,
                    revision,
                    encoder,
                    &next.generation.documents,
                )?;
                (members, file)
            }
        };
        next.files.insert(route, file);
        detail_family::install(&mut next.index, &mut next.details, &path, members)?;
    }
    Ok(())
}

/// Project the inputs of every detail before any is published, so a failed projection
/// publishes nothing.
fn inputs<'a>(
    sources: &BTreeMap<String, Arc<EntryDetail>>,
    index: &CatalogueReadModel,
    result: Option<&'a ComparisonResult>,
) -> Result<BTreeMap<String, Inputs<'a>>> {
    let references = sources
        .iter()
        .map(|(path, detail)| (path.clone(), detail.as_ref()))
        .collect();
    let mut usage = projection_usage::workspaces(&references, index);
    let projections =
        result.map(|result| (Evidence::new(result), WorkspaceProjection::new(result)));
    sources
        .iter()
        .map(|(path, source)| {
            let workspace = usage.remove(path);
            let projected = match &projections {
                Some((evidence, workspaces)) => Inputs {
                    workspace: compared(workspaces.workspace(path, source, workspace))?,
                    evidence: evidence.entry(path, source),
                },
                None => Inputs {
                    workspace,
                    evidence: EntryEvidence::default(),
                },
            };
            Ok((path.clone(), projected))
        })
        .collect()
}

/// Whether `record` equals the detail that `rebuilt` makes from `source` and its inputs,
/// apart from its `detailId` and the revision that each publication stamps.
fn builds(
    record: &EntryDetail,
    source: &EntryDetail,
    workspace: Option<&Workspace>,
    evidence: &EntryEvidence<'_>,
) -> bool {
    record.revision.is_some()
        && record.workspace.as_ref() == workspace
        && evidence.matches(record)
        && (std::ptr::eq(record, source) || same_source(record, source))
}

/// Whether the fields that a Changes publication keeps from its source are equal.
fn same_source(record: &EntryDetail, source: &EntryDetail) -> bool {
    let EntryDetail {
        schema_version,
        identity,
        detail_id: _,
        revision: _,
        entry,
        details,
        reasons: _,
        before: _,
        views,
        props,
        prop_schema,
        controls,
        control_order,
        document_key,
        document_keys,
        resource_evidence: _,
        workspace: _,
    } = record;
    *schema_version == source.schema_version
        && identity == &source.identity
        && entry == &source.entry
        && details == &source.details
        && props == &source.props
        && prop_schema == &source.prop_schema
        && controls == &source.controls
        && control_order == &source.control_order
        && document_key == &source.document_key
        && document_keys == &source.document_keys
        && views.len() == source.views.len()
        && views.iter().zip(&source.views).all(|(view, source)| {
            let DetailView {
                viewport,
                color_scheme,
                document_key,
                usage,
                state: _,
                ignored_ids: _,
                resource_evidence: _,
                same_document: _,
                live,
            } = view;
            *viewport == source.viewport
                && *color_scheme == source.color_scheme
                && document_key == &source.document_key
                && usage == &source.usage
                && live == &source.live
        })
}

/// The source without its earlier Changes projection, with this publication's inputs.
fn rebuilt(
    source: &EntryDetail,
    workspace: Option<Workspace>,
    evidence: EntryEvidence<'_>,
    revision: u64,
) -> EntryDetail {
    let mut detail = source.clone();
    detail.revision = Some(revision);
    detail.reasons = None;
    detail.before = None;
    detail.resource_evidence = None;
    detail.workspace = workspace;
    for view in &mut detail.views {
        view.state = None;
        view.ignored_ids = None;
        view.resource_evidence = None;
        view.same_document = None;
    }
    evidence.apply(&mut detail);
    detail
}

#[cfg(test)]
#[path = "_tests_/changes_detail_tests.rs"]
mod changes_detail_tests;
