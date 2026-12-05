//! Check the separators in the library search path.

use std::ffi::{OsStr, OsString};

use super::{SEARCH_PATHS, absolute_entries};

#[test]
fn library_path_keeps_absolute_entries_with_both_separators() {
    let (_, additional_separator) = SEARCH_PATHS
        .into_iter()
        .find(|(name, _)| *name == "LD_LIBRARY_PATH")
        .expect("library search path rule");
    let value = OsStr::new("/lib/one;relative:/lib/two");
    assert_eq!(
        absolute_entries(value, additional_separator),
        Some(OsString::from("/lib/one:/lib/two"))
    );
}
