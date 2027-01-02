//! A key holds as long as its side gives the same digest.

use std::sync::{Arc, Mutex};

use super::{PreloadKey, PreloadState};

#[derive(Default)]
struct State(Mutex<Option<String>>);

impl PreloadState for State {
    fn digest(&self) -> Option<String> {
        self.0.lock().unwrap().clone()
    }
}

#[test]
fn a_key_keeps_its_digest_and_tells_when_the_side_has_another_one() {
    let state = Arc::new(State::default());
    let without = PreloadKey::new(state.clone());
    assert_eq!(without.digest(), None);
    assert!(without.holds());

    *state.0.lock().unwrap() = Some("edit".to_owned());
    assert!(!without.holds());
    let key = PreloadKey::new(state);
    assert_eq!(key.digest(), Some("edit"));
    assert!(key.holds());
}
