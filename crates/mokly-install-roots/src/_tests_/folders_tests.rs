//! Package roots keep Node's order and install candidates start at the root.

use crate::folders::{directories, install_directories, package_roots};

#[test]
fn ancestors_are_nearest_first_and_end_at_the_repository() {
    assert_eq!(directories("app/nested"), ["app/nested", "app", ""]);
    assert_eq!(directories(""), [""]);
    assert_eq!(directories("."), [""]);
}

#[test]
fn package_roots_keep_ancestor_order_and_add_only_new_configured_roots() {
    assert_eq!(
        package_roots("app", ["".to_owned(), "tools".to_owned()]),
        ["app", "", "tools"]
    );
}

#[test]
fn install_candidates_start_at_the_root_and_add_each_root_and_its_ancestors() {
    let roots = package_roots("apps/site", ["tools/ui".to_owned(), "ts".to_owned()]);
    assert_eq!(
        install_directories(&roots),
        ["", "apps/site", "apps", "tools/ui", "tools", "ts"]
    );
    assert_eq!(
        install_directories(&package_roots("", ["ts".to_owned()])),
        ["", "ts"]
    );
    assert_eq!(install_directories(&[]), [""]);
}
