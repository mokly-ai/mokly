//! Completion records publish only changed details and keep document keys intact.
//! A detail that only gains its settled workspace shares the usage record that equals it.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::namespace::viewer;
use mokly_model::projection_usage;
use mokly_model::public_detail::{EntryDetail, Workspace};
use mokly_model::usage::CatalogueUsage;

use crate::detail_encoding::DetailEncoder;
use crate::detail_family;
use crate::detail_publication::{PublicationKind, equivalent_with};
use crate::error::Result;
use crate::live_publication;
use crate::revision::RevisionLease;
use crate::revision_file::RevisionFile;
use crate::snapshot::{Snapshot, encode_index};

use self::workspace::{usage_ready, withdraw_workspaces};

mod recovery;
mod workspace;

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

/// Usage to publish, with the provenance that can replace a completion.
pub(crate) struct UsageUpdate<'a> {
    pub(crate) route: &'a str,
    pub(crate) value: UsageValue<'a>,
}

pub(crate) enum UsageValue<'a> {
    First(Cow<'a, CatalogueUsage>),
    Probe(Arc<CatalogueUsage>),
}

impl UsageValue<'_> {
    fn usage(&self) -> &CatalogueUsage {
        match self {
            Self::First(usage) => usage,
            Self::Probe(usage) => usage,
        }
    }
}

#[cfg(test)]
impl<'a> From<&'a (String, CatalogueUsage)> for UsageUpdate<'a> {
    fn from((route, usage): &'a (String, CatalogueUsage)) -> Self {
        Self {
            route,
            value: UsageValue::First(Cow::Borrowed(usage)),
        }
    }
}

pub(crate) struct CompletionPublication {
    pub(crate) snapshot: Arc<Snapshot>,
    pub(crate) failure: Option<recovery::RecoveryFailure>,
}

impl From<Arc<Snapshot>> for CompletionPublication {
    fn from(snapshot: Arc<Snapshot>) -> Self {
        Self {
            snapshot,
            failure: None,
        }
    }
}

#[cfg(test)]
pub(crate) fn complete<'a>(
    current: &Snapshot,
    updates: impl IntoIterator<Item = impl Into<UsageUpdate<'a>>>,
    encoder: &dyn DetailEncoder,
) -> Result<Option<Arc<Snapshot>>> {
    Ok(project(current, updates, encoder)?.map(|publication| publication.snapshot))
}

pub(crate) fn project<'a>(
    current: &Snapshot,
    updates: impl IntoIterator<Item = impl Into<UsageUpdate<'a>>>,
    encoder: &dyn DetailEncoder,
) -> Result<Option<CompletionPublication>> {
    let changed: Vec<_> = updates
        .into_iter()
        .filter_map(|update| {
            let UsageUpdate { route, value } = update.into();
            let view = current.views.get(route)?;
            if current.completed.contains_key(route) {
                let UsageValue::Probe(usage) = &value else {
                    return live_publication::marker_changed(current, route)
                        .then_some((view, value));
                };
                let detail = current.details.get(&view.path)?;
                let index = view_index(detail, view)?;
                if detail.views[index].usage == **usage
                    && !live_publication::marker_changed(current, route)
                {
                    return None;
                }
            }
            Some((view, value))
        })
        .collect();
    if changed.is_empty() {
        return Ok(None);
    }
    let probe_update = changed
        .iter()
        .any(|(_, value)| matches!(value, UsageValue::Probe(_)));
    let mut next = current.clone();
    let mut written = BTreeSet::new();
    for (view, value) in changed {
        let usage = value.usage();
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
    let mut workspaces = if usage_ready(&next) {
        if probe_update && let Some(publication) = recovery::project(current, &next, encoder)? {
            return Ok(Some(publication));
        }
        settled_workspaces(&next)
    } else {
        if probe_update {
            withdraw_workspaces(&mut next, &mut written);
        }
        BTreeMap::new()
    };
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
        return Ok(Some(Arc::new(next).into()));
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
    Ok(Some(Arc::new(next).into()))
}

fn view_index(detail: &EntryDetail, view: &RenderRoute) -> Option<usize> {
    detail.views.iter().position(|candidate| {
        Some(candidate.viewport) == view.viewport && candidate.color_scheme == view.color_scheme
    })
}

/// The workspaces that complete ready usage settles, when no Changes projection owns them.
fn settled_workspaces(next: &Snapshot) -> BTreeMap<String, Workspace> {
    if next.changes.is_some() {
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
    let shared = next
        .recent_details
        .matching(
            path,
            PublicationKind::Usage,
            &members,
            previous.iter().zip(&inputs),
            |record, member, (old, workspace)| {
                Arc::ptr_eq(member, old)
                    && equivalent_with(
                        member,
                        workspace.as_ref().or(member.workspace.as_ref()),
                        record,
                    )
            },
        )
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
    let Some(index) = view_index(detail, view) else {
        return false;
    };
    let live = if next.generation.documents.live_views().is_some() {
        live_publication::marker(next.generation.documents.as_ref(), &view.route)
    } else {
        detail.views[index].live.clone()
    };
    if detail.views[index].usage == *usage && detail.views[index].live == live {
        return false;
    }
    let view = &mut Arc::make_mut(detail).views[index];
    view.usage = usage.clone();
    view.live = live;
    true
}
