//! Project live view availability before compile and after a static fallback.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::namespace::viewer;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::True;
use mokly_model::routes;

use crate::backend::Documents;
use crate::error::Result;
use crate::publication::SharedPublication;
use crate::replacement;
use crate::revision::RevisionLease;
use crate::revision_file::RevisionFile;
use crate::snapshot::{Snapshot, encode_index};

pub(crate) fn mark(details: &mut BTreeMap<String, EntryDetail>, documents: &dyn Documents) {
    if documents.live_views().is_some() {
        for (path, detail) in details {
            apply(path, detail, documents);
        }
    }
}

pub(crate) fn marker(documents: &dyn Documents, route: &str) -> Option<True> {
    (documents.live_views()?.is_live(route) && documents.accepts_live(route)).then_some(True)
}

pub(crate) fn marker_changed(current: &Snapshot, route: &str) -> bool {
    if current.documents.live_views().is_none() {
        return false;
    }
    let Some(view) = current.views.get(route) else {
        return false;
    };
    let old = current.details.get(&view.path).and_then(|detail| {
        detail.views.iter().find(|candidate| {
            Some(candidate.viewport) == view.viewport && candidate.color_scheme == view.color_scheme
        })
    });
    old.is_some_and(|old| old.live != marker(current.documents.as_ref(), route))
}

fn apply(path: &str, detail: &mut EntryDetail, documents: &dyn Documents) -> bool {
    let mut changed = false;
    for view in &mut detail.views {
        let route = routes::view(path, view.viewport, view.color_scheme);
        let next = marker(documents, &route);
        changed |= view.live != next;
        view.live = next;
    }
    changed
}

impl SharedPublication {
    pub(crate) fn revise_live(&self, origin: &Snapshot) -> Result<()> {
        let _build = self.build.lock().unwrap_or_else(|error| error.into_inner());
        if origin.documents.live_views().is_none() {
            return Ok(());
        }
        loop {
            let current = {
                let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
                let current = &state.delivery.snapshot;
                if state.closed || !Arc::ptr_eq(&current.documents, &origin.documents) {
                    return Ok(());
                }
                current.clone()
            };
            let Some(revision) = current.index.revision.checked_add(1) else {
                return Ok(());
            };
            let mut changed = false;
            let details = current
                .details
                .iter()
                .map(|(path, detail)| {
                    let mut detail = detail.as_ref().clone();
                    changed |= apply(path, &mut detail, current.documents.as_ref());
                    (path.clone(), detail)
                })
                .collect();
            if !changed {
                return Ok(());
            }
            let mut next = current.as_ref().clone();
            next.index.revision = revision;
            next.lease = Arc::new(RevisionLease::default());
            next.details = replacement::encode_details(
                details,
                &mut next.index,
                Some(&current),
                &mut next.recent_details,
                &mut next.files,
                self.encoder.as_ref(),
                &next.generation.documents,
            )?;
            next.files.insert(
                viewer("index.json"),
                RevisionFile::new(encode_index(&next.index)),
            );
            let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
            if state.closed {
                return Ok(());
            }
            if Arc::ptr_eq(&state.delivery.snapshot, &current) {
                state.publish(Arc::new(next));
                return Ok(());
            }
        }
    }
}
