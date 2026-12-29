//! The longest temporary folder that takes the socket of Chromium.

use std::path::Path;

use super::takes_socket;

#[test]
fn the_limit_of_a_temporary_folder_counts_the_bytes_of_its_path() {
    let longest = if cfg!(target_os = "macos") { 50 } else { 62 };
    let ascii = format!("/{}", "t".repeat(longest - 1));
    let accented = format!("/{}t", "é".repeat(longest / 2 - 1));
    assert_eq!((ascii.len(), accented.len()), (longest, longest));
    for folder in [ascii, accented] {
        assert!(takes_socket(Path::new(&folder)), "{folder}");
        assert!(!takes_socket(Path::new(&format!("{folder}t"))), "{folder}t");
    }
}
