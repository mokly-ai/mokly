//! Check that Unix Mokly binaries do not need bundled libraries dynamically.

use std::path::Path;
use std::process::Command;

#[test]
fn libgit2_build_uses_the_vendored_library() {
    assert!(
        libgit2_sys::vendored(),
        "libgit2-sys must build the bundled libgit2 library"
    );
}

#[test]
fn mokly_binary_has_no_dynamic_zlib_or_libgit2_dependency() {
    let libraries = linked_libraries();
    let bundled = libraries
        .iter()
        .filter(|library| is_bundled_library(library))
        .collect::<Vec<_>>();
    assert!(
        bundled.is_empty(),
        "mokly must not need bundled libraries dynamically: {bundled:?}; all libraries: {libraries:?}"
    );
}

fn is_bundled_library(library: &str) -> bool {
    let file_name = Path::new(library)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(library)
        .to_ascii_lowercase();
    file_name.starts_with("libz.") || file_name.starts_with("libgit2.")
}

#[cfg(target_os = "linux")]
fn linked_libraries() -> Vec<String> {
    let output = Command::new("readelf")
        .args(["-d", env!("CARGO_BIN_EXE_mokly")])
        .output()
        .unwrap_or_else(|error| panic!("readelf is required to inspect mokly: {error}"));
    assert!(
        output.status.success(),
        "readelf failed for mokly: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter_map(|line| line.split_once("Shared library: ["))
        .filter_map(|(_, rest)| rest.strip_suffix("]"))
        .map(str::to_owned)
        .collect()
}

#[cfg(target_os = "macos")]
fn linked_libraries() -> Vec<String> {
    let output = Command::new("otool")
        .args(["-L", env!("CARGO_BIN_EXE_mokly")])
        .output()
        .unwrap_or_else(|error| panic!("otool is required to inspect mokly: {error}"));
    assert!(
        output.status.success(),
        "otool failed for mokly: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .skip(1)
        .filter_map(|line| line.split_whitespace().next())
        .map(str::to_owned)
        .collect()
}
