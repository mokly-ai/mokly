//! Kept capture views in route order, in one allocation, for lookups by route.

use std::mem;

use mokly_graph::collection_input::VIEW_SLOT_BYTES;
use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::packed_closure::PackedClosure;
use mokly_graph::packed_view::PackedView;

use crate::comparison_capture::CapturedView;

/// Kept views sorted by route. Each view takes one slot of one slice, so the
/// charge of a view covers its storage also when the capture keeps few views.
#[derive(Default)]
pub(crate) struct CapturedViews(Box<[(String, CapturedView)]>);

// A view's charge covers its slot also in a slice that keeps twice the length.
const _: () = assert!(
    2 * mem::size_of::<(String, CapturedView)>()
        <= VIEW_SLOT_BYTES
            + mem::size_of::<ContentIdentity>()
            + mem::size_of::<PackedView>()
            + mem::size_of::<PackedClosure>()
);

impl CapturedViews {
    /// The kept view of one route.
    pub(crate) fn get(&self, route: &str) -> Option<&CapturedView> {
        let index = self
            .0
            .binary_search_by(|(kept, _)| kept.as_str().cmp(route))
            .ok()?;
        self.0.get(index).map(|(_, view)| view)
    }

    /// Whether the capture keeps the view of one route.
    pub(crate) fn contains_key(&self, route: &str) -> bool {
        self.get(route).is_some()
    }

    /// The number of kept views.
    pub(crate) fn len(&self) -> usize {
        self.0.len()
    }
}

impl FromIterator<(String, CapturedView)> for CapturedViews {
    /// Sort the views by route. A capture supplies each route once, in order.
    fn from_iter<I: IntoIterator<Item = (String, CapturedView)>>(views: I) -> Self {
        let mut views: Vec<_> = views.into_iter().collect();
        views.sort_by(|(left, _), (right, _)| left.cmp(right));
        Self(views.into_boxed_slice())
    }
}
