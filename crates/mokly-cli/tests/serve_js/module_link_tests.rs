//! A link of an installation that moves to another package during the first preparation publishes
//! with one rebuild, although the package that the sidecar read stays in place.

use std::fs;
use std::os::unix::fs::symlink;
use std::path::Path;

use super::module_watch_tests::{an_install_during_the_first_preparation_publishes, installed};

/// Copy the package to `next`, and change only its value.
fn next_version(package: &Path, next: &Path) {
    fs::create_dir(next).unwrap();
    for file in ["package.json", "index.js", "child.mjs"] {
        let text = fs::read_to_string(package.join(file)).unwrap();
        installed(&next.join(file), &text);
    }
    installed(&next.join("value.js"), "export const label = 'After';");
}

#[tokio::test]
async fn a_package_root_link_moved_before_the_mapping_publishes_with_one_rebuild() {
    let store = tempfile::tempdir().unwrap();
    an_install_during_the_first_preparation_publishes(&|root, package| {
        next_version(package, &store.path().join("fixture-native"));
        let next = root.join("installed/next");
        symlink(store.path(), &next).unwrap();
        (next, root.join("installed/node_modules"))
    })
    .await;
}

#[tokio::test]
async fn a_package_link_moved_before_the_mapping_publishes_with_one_rebuild() {
    an_install_during_the_first_preparation_publishes(&|_, package| {
        let modules = package.parent().unwrap();
        let store = modules.join(".store");
        fs::create_dir(&store).unwrap();
        next_version(package, &store.join("two"));
        fs::rename(package, store.join("one")).unwrap();
        symlink(".store/one", package).unwrap();
        let next = modules.join(".next");
        symlink(".store/two", &next).unwrap();
        (next, package.into())
    })
    .await;
}
