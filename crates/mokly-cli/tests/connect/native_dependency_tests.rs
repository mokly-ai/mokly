//! Check that Unix Mokly binaries do not need bundled libraries dynamically.

use std::path::Path;
use std::process::Command;

/// The tool that lists the shared libraries of a binary, and its flag.
#[cfg(target_os = "linux")]
const LIBRARY_TOOL: (&str, &str) = ("readelf", "-d");
/// The tool that lists the shared libraries of a binary, and its flag.
#[cfg(target_os = "macos")]
const LIBRARY_TOOL: (&str, &str) = ("otool", "-L");

#[test]
fn libgit2_build_uses_the_vendored_library() {
    assert!(
        libgit2_sys::vendored(),
        "libgit2-sys must build the bundled libgit2 library"
    );
}

#[test]
fn mokly_binary_has_no_dynamic_zlib_or_libgit2_dependency() {
    let (tool, flag) = LIBRARY_TOOL;
    let output = Command::new(tool)
        .args([flag, env!("CARGO_BIN_EXE_mokly")])
        .env("LC_ALL", "C")
        .output()
        .unwrap_or_else(|error| panic!("{tool} is required to inspect mokly: {error}"));
    assert!(
        output.status.success(),
        "{tool} failed for mokly: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let listing = String::from_utf8_lossy(&output.stdout);
    let libraries = linked_libraries(&listing);
    assert!(
        !libraries.is_empty(),
        "{tool} listed no shared library of mokly. Its output:\n{listing}"
    );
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
fn linked_libraries(listing: &str) -> Vec<String> {
    listing
        .lines()
        .filter_map(|line| line.split_once("Shared library: ["))
        .filter_map(|(_, rest)| rest.strip_suffix("]"))
        .map(str::to_owned)
        .collect()
}

#[cfg(target_os = "macos")]
fn linked_libraries(listing: &str) -> Vec<String> {
    listing
        .lines()
        .skip(1)
        .filter_map(|line| line.split_whitespace().next())
        .map(str::to_owned)
        .collect()
}
