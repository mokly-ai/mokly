//! Details of a base catalogue whose removed entries name their snapshots.

use std::collections::BTreeMap;

use mokly_model::public_detail::EntryDetail;

use crate::comparison_types::ComparisonResult;

use super::support::details;

pub(super) fn historical(result: &ComparisonResult) -> BTreeMap<String, EntryDetail> {
    let mut details = details(&result.before.catalogue().model);
    for removed in &result.snapshot.removed_entries {
        let detail = details.get_mut(&removed.entry.metadata().path).unwrap();
        detail.revision = None;
        detail.entry.snapshot_id = Some(removed.snapshot_id.clone());
    }
    details
}
