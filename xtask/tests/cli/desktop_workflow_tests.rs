//! Electron download isolation and caching in hosted CI.

use std::fs;

use super::support::repository;

#[test]
fn desktop_ci_keeps_electron_downloads_on_the_desktop_job() {
    let text = fs::read_to_string(repository().join(".github/workflows/ci.yml")).unwrap();
    assert!(text.contains("command: cloud-desktop"));
    assert!(text.contains("browser_workspace: \"@mokly-cloud/desktop\""));
    assert!(text.contains(
        "ELECTRON_SKIP_BINARY_DOWNLOAD: ${{ matrix.command != 'cloud-desktop' && '1' || '' }}"
    ));
    assert!(text.contains("path: ~/.cache/electron"));
    assert!(text.contains("key: electron-${{ runner.os }}-${{ runner.arch }}-44.11.3"));
    let site = fs::read_to_string(repository().join(".github/workflows/site.yml")).unwrap();
    assert!(site.contains("ELECTRON_SKIP_BINARY_DOWNLOAD: \"1\""));
}
