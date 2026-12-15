//! Publication states keep their JSON and database spellings.

#![allow(clippy::unwrap_used)]

use serde_json::{json, to_value};

use super::PublicationState;

#[test]
fn publication_states_use_the_same_wire_and_database_names() {
    for (state, name) in [
        (PublicationState::Uploading, "uploading"),
        (PublicationState::Validating, "validating"),
        (PublicationState::Ready, "ready"),
        (PublicationState::Failed, "failed"),
        (PublicationState::Expired, "expired"),
    ] {
        assert_eq!(state.as_str(), name, "database name of {state:?}");
        assert_eq!(
            to_value(state).unwrap(),
            json!(name),
            "wire name of {state:?}"
        );
    }
}
