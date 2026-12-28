//! The paths that Mokly writes itself start no action, and similar names do.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use crate::event::{Action, Event, Kind};
use crate::plan::Plan;
use crate::plan_tests::config;

#[test]
fn static_output_and_reservations_are_denied_without_reading_markers() {
    let plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    for path in [
        "/repo/mokly-static/generated.html",
        "/repo/.mokly-export-reservations/pending",
    ] {
        assert!(plan.denied(Path::new(path), false));
        assert_eq!(
            plan.classify(&Event::new(path.into(), Kind::Membership)),
            None
        );
    }
}

/// The first build beside an output makes its reservation folder under a private name.
#[test]
fn a_private_reservation_folder_is_left_out_and_a_folder_with_a_similar_name_is_not() {
    let mut config = config();
    let mut root = config.roots[0].clone();
    root.directory = "/repo".into();
    root.identity = "/repo".into();
    config.roots = vec![root];
    let plan = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
    for (folder, left_out) in [
        (".mokly-export-reservations-41-0", true),
        (".mokly-export-reservations-", false),
        (".mokly-export-reservations-41", false),
        (".mokly-export-reservations-41-", false),
        (".mokly-export-reservations-41-0-old", false),
        (".mokly-export-reservations-backup", false),
        (".mokly-export-reservations2", false),
        ("mokly-export-reservations-41-0", false),
        ("build/.mokly-export-reservations", true),
        ("specs/pages/.mokly-export-reservations-41-0", true),
        ("build/.mokly-export-reservations-backup", false),
    ] {
        let folder = Path::new("/repo").join(folder);
        assert_eq!(plan.pruned(&folder, true), left_out, "{folder:?}");
        assert_eq!(plan.denied(&folder, true), left_out, "{folder:?}");
        let page = folder.join("home.screen.html");
        assert_eq!(plan.denied(&page, false), left_out, "{page:?}");
        assert_eq!(
            plan.classify(&Event::new(page.clone(), Kind::Membership)),
            (!left_out).then_some(Action::Rebuild),
            "{page:?}"
        );
    }
}

/// The walk of a root starts at the root, so a name above it leaves nothing out.
#[test]
fn a_root_inside_a_folder_with_a_reservation_name_is_watched() {
    let mut config = config();
    for (folder, name) in [
        ("/repo", ".mokly-export-reservations"),
        ("/repo/build", ".mokly-export-reservations-41-0"),
    ] {
        let folder = Path::new(folder).join(name);
        config.roots[0].directory = folder.join("specs");
        config.roots[0].identity = folder.join("specs");
        let plan = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
        for (page, action) in [
            ("specs/home.screen.html", Some(Action::Rebuild)),
            ("specs/.mokly-export-reservations/home.screen.html", None),
            ("home.screen.html", None),
        ] {
            let page = folder.join(page);
            assert_eq!(
                plan.classify(&Event::new(page.clone(), Kind::Membership)),
                action,
                "{page:?}"
            );
        }
    }
}

/// The move of the folder into place names the private path when nothing is there.
#[test]
fn a_reservation_folder_that_moves_in_a_lookup_directory_starts_no_rebuild() {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    plan.resolution(
        &BTreeSet::new(),
        &BTreeMap::from([(String::new(), BTreeSet::new())]),
        &BTreeMap::new(),
        None,
        None,
    );
    let moved =
        |name: &str| plan.classify(&Event::new(Path::new("/repo").join(name), Kind::Membership));
    assert_eq!(moved(".mokly-export-reservations-41-0"), None);
    assert_eq!(moved(".mokly-export-reservations"), None);
    assert_eq!(
        moved(".mokly-export-reservations-backup"),
        Some(Action::Rebuild)
    );
}
