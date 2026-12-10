//! Completion records publish only changed details and keep document keys intact.
//! A detail that only gains its settled workspace shares the usage record that equals it.

use std::borrow::Cow;
use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::namespace::viewer;
use mokly_model::projection;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::usage::CatalogueUsage;

use crate::detail_encoding::DetailEncoder;
use crate::detail_publication::PublicationKind;
use crate::error::Result;
use crate::revision::RevisionLease;
use crate::revision_file::RevisionFile;
use crate::snapshot::{Snapshot, encode_index};

use self::workspace::{SharedWorkspaces, update_workspaces, usage_ready, withdraw_workspaces};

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
                    return None;
                };
                let detail = current.details.get(&view.path)?;
                let index = view_index(detail, view)?;
                if detail.views[index].usage == **usage {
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
    let mut shared = if usage_ready(&next) {
        if probe_update && let Some(publication) = recovery::project(current, &next, encoder)? {
            return Ok(Some(publication));
        }
        update_workspaces(&mut next, current, &mut written)
    } else {
        if probe_update {
            withdraw_workspaces(&mut next, &mut written);
        }
        SharedWorkspaces::new()
    };
    let dirty = changed_paths(&mut next, current, written, &shared);
    if dirty.is_empty() {
        return Ok(Some(Arc::new(next).into()));
    }
    let Some(revision) = current.index.revision.checked_add(1) else {
        return Ok(None);
    };
    next.lease = Arc::new(RevisionLease::default());
    next.index.revision = revision;
    for path in &dirty {
        let route = viewer(&format!("entries/{path}.json"));
        let file = if let Some((record, file)) = shared.remove(path) {
            next.details.insert(path.clone(), record);
            file
        } else if let Some(detail) = next.details.get_mut(path) {
            Arc::make_mut(detail).revision = Some(revision);
            let adjacent = current.details.get(path).zip(current.files.get(&route));
            next.recent_details
                .publish(PublicationKind::Usage, detail, adjacent, encoder)?
        } else {
            continue;
        };
        if let Some(detail) = next.details.get(path) {
            projection::set_detail_id(&mut next.index, path, &detail.detail_id);
        }
        next.files.insert(route, file);
    }
    let index_file = encode_index(&next.index);
    next.files
        .insert(viewer("index.json"), RevisionFile::new(index_file));
    Ok(Some(Arc::new(next).into()))
}

fn view_index(detail: &EntryDetailV4, view: &RenderRoute) -> Option<usize> {
    detail.views.iter().position(|candidate| {
        Some(candidate.viewport) == view.viewport && candidate.color_scheme == view.color_scheme
    })
}

/// Write one view's usage, and copy the detail only when the value changes.
/// Return whether the detail has the view.
fn write_usage(next: &mut Snapshot, view: &RenderRoute, usage: &CatalogueUsage) -> bool {
    let Some(detail) = next.details.get_mut(&view.path) else {
        return false;
    };
    let Some(index) = view_index(detail, view) else {
        return false;
    };
    if detail.views[index].usage != *usage {
        Arc::make_mut(detail).views[index].usage = usage.clone();
    }
    true
}

/// Keep the written paths whose detail changed, and restore the origin's value where the
/// written values left the detail equal to it. A shared record always changes its path.
fn changed_paths(
    next: &mut Snapshot,
    current: &Snapshot,
    written: BTreeSet<String>,
    shared: &SharedWorkspaces,
) -> BTreeSet<String> {
    written
        .into_iter()
        .filter(|path| {
            if shared.contains_key(path) {
                return true;
            }
            let Some(detail) = next.details.get_mut(path) else {
                return false;
            };
            if let Some(previous) = current.details.get(path)
                && (Arc::ptr_eq(detail, previous) || **detail == **previous)
            {
                *detail = previous.clone();
                false
            } else {
                true
            }
        })
        .collect()
}
