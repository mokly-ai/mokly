//! Completion records publish only changed details and keep document keys intact.
//! A detail that only gains its settled workspace shares the usage record that equals it.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::namespace::viewer;
use mokly_model::projection_usage;
use mokly_model::public_detail::Workspace;
use mokly_model::usage::CatalogueUsage;

use crate::detail_encoding::DetailEncoder;
use crate::detail_family;
use crate::detail_publication::{PublicationKind, equivalent_with};
use crate::error::Result;
use crate::revision::RevisionLease;
use crate::revision_file::RevisionFile;
use crate::snapshot::{Snapshot, encode_index};

/// A document's position and detail context in one immutable graph generation.
#[derive(Clone)]
pub struct RenderRoute {
    /// Generated path, without its public prefix.
    pub route: String,
    /// Canonical entry path.
    pub path: String,
    /// Visual axis, absent for pages and Markdown.
    pub viewport: Option<Viewport>,
    /// Effective color scheme.
    pub color_scheme: ColorScheme,
}

/// Completion state retains no duplicate usage records or rendered bytes.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Completion {
    /// The document produced ready usage.
    Ready,
    /// The render failed or supplied unavailable usage.
    Unavailable,
}

pub(crate) fn complete(
    current: &Snapshot,
    updates: &[(String, CatalogueUsage)],
    encoder: &dyn DetailEncoder,
) -> Result<Option<Arc<Snapshot>>> {
    let changed: Vec<_> = updates
        .iter()
        .filter_map(|(route, usage)| {
            let view = current.views.get(route)?;
            (!current.completed.contains_key(route)).then_some((view, usage))
        })
        .collect();
    if changed.is_empty() {
        return Ok(None);
    }
    let mut next = current.clone();
    let mut written = BTreeSet::new();
    for (view, usage) in changed {
        if write_usage(&mut next, view, usage) {
            written.insert(view.path.clone());
        }
        let completion = if matches!(usage, CatalogueUsage::Ready { .. }) {
            Completion::Ready
        } else {
            Completion::Unavailable
        };
        next.completed.insert(view.route.clone(), completion);
    }
    let mut workspaces = settled_workspaces(&next);
    let dirty: Vec<_> = detail_family::layout(&next.index)
        .into_iter()
        .filter(|(_, members)| {
            members.iter().any(|path| {
                written.contains(path)
                    || workspaces.get(path).is_some_and(|workspace| {
                        next.details
                            .get(path)
                            .is_some_and(|detail| detail.workspace.as_ref() != Some(workspace))
                    })
            })
        })
        .collect();
    if dirty.is_empty() {
        return Ok(Some(Arc::new(next)));
    }
    let Some(revision) = current.index.revision.checked_add(1) else {
        return Ok(None);
    };
    next.lease = Arc::new(RevisionLease::default());
    next.index.revision = revision;
    for (path, paths) in dirty {
        publish_family(&mut next, current, &path, &paths, &mut workspaces, encoder)?;
    }
    let index_file = encode_index(&next.index);
    next.files
        .insert(viewer("index.json"), RevisionFile::new(index_file));
    Ok(Some(Arc::new(next)))
}

fn settled_workspaces(next: &Snapshot) -> BTreeMap<String, Workspace> {
    if next.changes.is_some()
        || next.completed.len() != next.views.len()
        || next
            .completed
            .values()
            .any(|value| *value != Completion::Ready)
    {
        return BTreeMap::new();
    }
    let details = next
        .details
        .iter()
        .map(|(path, detail)| (path.clone(), detail.as_ref()))
        .collect();
    projection_usage::workspaces(&details, &next.index)
}

fn publish_family(
    next: &mut Snapshot,
    current: &Snapshot,
    path: &str,
    paths: &[String],
    workspaces: &mut BTreeMap<String, Workspace>,
    encoder: &dyn DetailEncoder,
) -> Result<()> {
    let route = detail_family::route(path);
    let mut members = detail_family::members(paths, &next.details)?;
    let previous = detail_family::members(paths, &current.details)?;
    let inputs = paths
        .iter()
        .map(|path| workspaces.remove(path))
        .collect::<Vec<_>>();
    let shared =
        next.recent_details
            .record(path, PublicationKind::Usage)
            .filter(|(record, _)| {
                record.len() == members.len()
                    && members
                        .iter()
                        .zip(&previous)
                        .all(|(member, old)| Arc::ptr_eq(member, old))
                    && record.iter().zip(&members).zip(&inputs).all(
                        |((record, member), workspace)| {
                            equivalent_with(
                                member,
                                workspace.as_ref().or(member.workspace.as_ref()),
                                record,
                            )
                        },
                    )
            })
            .map(|(record, file)| (record.clone(), file.clone()));
    let file = if let Some((record, file)) = shared {
        members = record;
        file
    } else {
        for (detail, workspace) in members.iter_mut().zip(inputs) {
            if let Some(workspace) = workspace
                && detail.workspace.as_ref() != Some(&workspace)
            {
                Arc::make_mut(detail).workspace = Some(workspace);
            }
        }
        let adjacent = current.files.get(&route).map(|file| (&previous, file));
        next.recent_details.publish(
            PublicationKind::Usage,
            &mut members,
            adjacent,
            next.index.revision,
            encoder,
            &next.generation.documents,
        )?
    };
    detail_family::install(&mut next.index, &mut next.details, path, members)?;
    next.files.insert(route, file);
    Ok(())
}

/// Write one view's usage and return whether the value changed.
fn write_usage(next: &mut Snapshot, view: &RenderRoute, usage: &CatalogueUsage) -> bool {
    let Some(detail) = next.details.get_mut(&view.path) else {
        return false;
    };
    let Some(index) = detail.views.iter().position(|candidate| {
        Some(candidate.viewport) == view.viewport && candidate.color_scheme == view.color_scheme
    }) else {
        return false;
    };
    if detail.views[index].usage == *usage {
        return false;
    }
    Arc::make_mut(detail).views[index].usage = usage.clone();
    true
}
