//! Each edit of an input of `main.*` starts a rebuild, also one that a load reads or writes over.

use mokly_watch::event::{Action, Kind};

use super::Origin;
use super::serve_main_loads_tests::{COUNT, Lab, count};
use crate::serve_main_records::REBUILD_LIMIT;

#[test]
fn an_edit_before_the_limit_starts_the_count_again() {
    let lab = Lab::new();
    for page in 0..REBUILD_LIMIT * 2 {
        lab.begin(true);
        lab.write(COUNT, &page.to_string());
        lab.left(COUNT, Some("other"));
        assert_eq!(lab.origin(COUNT, Kind::File), Some(Origin::Load));
        lab.edit("specs/page.html", &page.to_string());
    }
}

#[test]
fn a_write_over_an_edit_that_another_load_read_starts_a_rebuild() {
    let lab = Lab::new();
    lab.write(COUNT, "same");
    let write = || {
        lab.begin(true);
        lab.write(COUNT, "same");
        // This load did not read the file, but the load of another folder did.
        lab.left(COUNT, Some("same"));
        lab.takes(COUNT)
    };
    assert_eq!([write(), write()], [true, false]);
    lab.edit(COUNT, "a person");
    assert_eq!([write(), write()], [true, false]);
}

#[test]
fn an_edit_that_the_next_load_writes_over_starts_the_count_again() {
    let lab = Lab::new();
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    lab.begin(true);
    // Two loads of one rebuild, with a save between them that Serve did not see yet.
    lab.write(COUNT, "11");
    lab.left(COUNT, Some("10"));
    assert_eq!(lab.origin(COUNT, Kind::File), None);
    lab.write(COUNT, "101");
    lab.left(COUNT, Some("100"));
    assert!(lab.takes(COUNT));
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT - 1);
}

#[test]
fn a_change_after_the_load_is_an_edit() {
    let lab = Lab::new();
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    lab.write(COUNT, "a person");
    assert_eq!(lab.origin(COUNT, Kind::File), Some(Origin::Edit));
    lab.files.lock().unwrap().clear();
    assert_eq!(lab.origin(COUNT, Kind::File), Some(Origin::Edit), "deleted");
    lab.left(COUNT, None);
    lab.left(COUNT, None);
    assert_eq!(lab.origin(COUNT, Kind::File), None, "deleted by the load");
}

#[test]
fn a_deletion_after_an_edit_is_an_edit() {
    let lab = Lab::new();
    for _ in 0..2 {
        lab.begin(true);
        lab.left(COUNT, None);
    }
    assert_eq!(lab.origin(COUNT, Kind::File), None, "deleted by the load");
    lab.edit(COUNT, "a person");
    lab.files.lock().unwrap().clear();
    assert_eq!(lab.origin(COUNT, Kind::File), Some(Origin::Edit));
}

#[test]
fn a_write_over_an_edit_that_an_earlier_load_only_read_starts_a_rebuild() {
    let lab = Lab::new();
    let same = |_: &str| "same".to_owned();
    assert_eq!(lab.rebuilds(same), 2);
    lab.begin(true);
    // The save came after the drain, so only the loads saw it.
    lab.load(Some("a person"), Vec::new());
    lab.left(COUNT, Some("same"));
    assert!(lab.takes(COUNT));
}

#[test]
fn a_deletion_after_an_edit_that_no_watch_reported_is_an_edit() {
    let lab = Lab::new();
    lab.begin(true);
    lab.left(COUNT, None);
    lab.write(COUNT, "a person");
    lab.begin(true);
    lab.files.lock().unwrap().clear();
    assert_eq!(lab.origin(COUNT, Kind::File), Some(Origin::Edit));
}

#[test]
fn an_edit_that_can_select_another_main_starts_the_count_again() {
    let lab = Lab::new();
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    lab.write(".storybook/main.js", "");
    assert!(lab.takes_as(".storybook/main.js", Action::Config));
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
}
