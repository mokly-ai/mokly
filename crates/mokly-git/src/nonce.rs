//! Values that no repository content can predict and that no other call repeats.

use std::hash::{BuildHasher, RandomState};

/// A new 32-digit hexadecimal value from the random keys of the standard library.
pub(crate) fn nonce() -> String {
    let first = RandomState::new().hash_one(0u8);
    let second = RandomState::new().hash_one(1u8);
    format!("{first:016x}{second:016x}")
}
