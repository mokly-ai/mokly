//! Make the places of a moved view from its references.

use std::sync::Arc;

use mokly_graph::resource_reach::ResourceReach;

use crate::resource_pairing::{DocumentPlace, Place};

use super::{component, stylesheet};

pub(super) fn place(before: &ResourceReach, after: &ResourceReach) -> Place {
    Place {
        before: before.path.clone(),
        after: after.path.clone(),
        component: component(after).map(str::to_owned),
        instances: [before, after].map(|reference| reference.instance_key.clone()),
        documents: stylesheet(&after.path).then(|| Arc::new(view(before, after))),
    }
}

/// The two views as documents, by a reference that each one writes.
fn view(before: &ResourceReach, after: &ResourceReach) -> DocumentPlace {
    DocumentPlace {
        routes: [before, after].map(|reference| reference.source.clone()),
        component: None,
    }
}

pub(super) fn document(place: &Place) -> DocumentPlace {
    DocumentPlace {
        routes: [place.before.clone(), place.after.clone()],
        component: place.component.clone(),
    }
}

pub(super) fn entry_place(before: &str, after: &str) -> Place {
    Place {
        before: before.into(),
        after: after.into(),
        component: None,
        instances: [None, None],
        documents: None,
    }
}
