//! Project live view availability before compile and after a static fallback.

use std::sync::Arc;

use mokly_model::namespace::viewer;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::routes;

use crate::backend::Documents;
use crate::error::Result;
use crate::publication::SharedPublication;
use crate::revision::RevisionLease;
use crate::revision_file::RevisionFile;
use crate::snapshot::{Snapshot, encode_index};

pub(crate) fn mark(index: &mut CatalogueReadModel, documents: &dyn Documents) -> bool {
    documents.live_views().is_some()
        && index.mark_live_views(|path, viewport, scheme| {
            eligible(documents, &routes::view(path, viewport, scheme))
        })
}

fn eligible(documents: &dyn Documents, route: &str) -> bool {
    documents
        .live_views()
        .is_some_and(|views| views.is_live(route))
        && documents.accepts_live(route)
}

pub(crate) fn marker_changed(current: &Snapshot, route: &str) -> bool {
    if current.documents.live_views().is_none() {
        return false;
    }
    let Some(view) = current.views.get(route) else {
        return false;
    };
    view.viewport
        .and_then(|viewport| {
            current
                .index
                .current_view(&view.path, viewport, view.color_scheme)
        })
        .is_some_and(|old| old.live.is_some() != eligible(current.documents.as_ref(), route))
}

pub(crate) fn index_revision(current: &Snapshot) -> Option<Arc<Snapshot>> {
    let revision = current.index.revision.checked_add(1)?;
    let mut next = current.clone();
    if !mark(&mut next.index, current.documents.as_ref()) {
        return None;
    }
    next.index.revision = revision;
    next.lease = Arc::new(RevisionLease::default());
    next.files.insert(
        viewer("index.json"),
        RevisionFile::new(encode_index(&next.index)),
    );
    Some(Arc::new(next))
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
            let Some(next) = index_revision(&current) else {
                return Ok(());
            };
            let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
            if state.closed {
                return Ok(());
            }
            if Arc::ptr_eq(&state.delivery.snapshot, &current) {
                state.publish(next);
                return Ok(());
            }
        }
    }
}
