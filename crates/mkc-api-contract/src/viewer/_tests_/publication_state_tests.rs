//! The domain lifecycle state keeps every public spelling.

#![allow(clippy::unwrap_used)]

use mkc_domain::publication::PublicationState;
use serde_json::to_value;

use super::PublicationStateView;

#[test]
fn state_mapping_preserves_all_wire_values() {
    for state in [
        PublicationState::Uploading,
        PublicationState::Validating,
        PublicationState::Ready,
        PublicationState::Failed,
        PublicationState::Expired,
    ] {
        assert_eq!(
            to_value(PublicationStateView::from(state)).unwrap(),
            to_value(state).unwrap()
        );
    }
}
