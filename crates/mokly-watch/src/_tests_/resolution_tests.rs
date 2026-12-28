//! Resolution metadata and shadowing candidates stay observable without broad walks.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use crate::event::{Action, Event, Kind};
use crate::plan::Plan;
use crate::plan_tests::config;

#[test]
fn resolution_candidates_rebuild_on_membership_but_ignore_unrelated_writes() {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    let roots = plan.roots.clone();
    plan.resolution(
        &BTreeSet::from(["package.json".into(), "library/tsconfig.json".into()]),
        &BTreeMap::from([("library".into(), BTreeSet::from(["editor.swap".into()]))]),
        &BTreeMap::new(),
        None,
        None,
    );
    assert_eq!(plan.roots, roots);
    for path in ["/repo/package.json", "/repo/library/tsconfig.json"] {
        assert_eq!(
            plan.classify(&Event::new(path.into(), Kind::File)),
            Some(Action::Rebuild)
        );
    }
    assert_eq!(
        plan.classify(&Event::new("/repo/library/new.ts".into(), Kind::Membership)),
        Some(Action::Rebuild)
    );
    assert_eq!(
        plan.classify(&Event::new("/repo/library/editor.swap".into(), Kind::File)),
        None
    );
    assert_eq!(
        plan.classify(&Event::new("/repo/library/new.ts".into(), Kind::File)),
        Some(Action::Rebuild),
        "a later write can replace the create descriptor in the inbox"
    );
    assert!(plan.targets().contains(Path::new("/repo/library")));
}
#[test]
fn an_outside_module_directory_needs_its_dependency_folder_and_no_cache_location() {
    let admitted = "/deps/node_modules/library";
    let escaped = "/deps/library";
    let cached = "/cache/node_modules/library";
    let directories = [admitted, escaped, cached]
        .map(|directory| (directory.into(), BTreeSet::from(["index.js".into()])))
        .into();
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    plan.resolution(
        &BTreeSet::new(),
        &directories,
        &BTreeMap::from([
            (admitted.into(), "/deps/node_modules".into()),
            (cached.into(), "/cache/node_modules".into()),
        ]),
        Some(Path::new("/cache")),
        None,
    );
    for (directory, action) in [
        (admitted, Some(Action::Rebuild)),
        (escaped, None),
        (cached, None),
    ] {
        assert_eq!(
            plan.classify(&Event::new(
                Path::new(directory).join("index.mjs"),
                Kind::Membership
            )),
            action,
            "{directory}"
        );
        assert_eq!(
            plan.targets().contains(Path::new(directory)),
            action.is_some(),
            "{directory}"
        );
    }
}

/// One rename can replace every name of a directory, and it gives no event for its files.
#[test]
fn a_moved_membership_directory_or_ancestor_rebuilds() {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    plan.resolution(
        &BTreeSet::new(),
        &BTreeMap::from([("vendor/theme/lib".into(), BTreeSet::new())]),
        &BTreeMap::new(),
        None,
        None,
    );
    for (path, action) in [
        ("/repo/vendor/theme/lib", Some(Action::Rebuild)),
        ("/repo/vendor/theme", Some(Action::Rebuild)),
        ("/repo/vendor", Some(Action::Rebuild)),
        ("/repo/vendor/theme/docs", None),
        ("/repo/vendor/theme/lib/nested", None),
    ] {
        assert_eq!(
            plan.classify(&Event::new(path.into(), Kind::Directory)),
            action,
            "{path}"
        );
    }
}

/// The scan of a root leaves out the output folder and enters a root inside it, without the
/// folders of that root.
#[test]
fn only_an_exact_input_that_the_scan_of_a_root_reaches_needs_no_target() {
    let mut config = config();
    for directory in ["/repo", "/repo/mokly-static/catalogue"] {
        let mut root = config.roots[0].clone();
        root.directory = directory.into();
        root.identity = directory.into();
        config.roots.push(root);
    }
    let sources = [
        ("lib/tokens.css", false),
        ("mokly-static/catalogue/page.html", false),
        ("mokly-static/catalogue/nested/page.html", true),
        ("mokly-static/lib/tokens.css", true),
        (".mokly-export-reservations/tokens.css", true),
        ("lib/dist/tokens.css", true),
    ];
    let plan = Plan::new(
        &config,
        &sources.map(|(path, _)| path.to_owned()),
        &[],
        &BTreeSet::new(),
    )
    .unwrap();
    let targets = plan.targets();
    for (path, target) in sources {
        assert_eq!(
            targets.contains(&Path::new("/repo").join(path)),
            target,
            "{path}"
        );
    }
}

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
        ("specs/.mokly-export-reservations-41-0", false),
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

#[test]
fn repository_resolution_membership_keeps_configuration_rescan_precedence() {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    plan.resolution(
        &BTreeSet::from(["package.json".into()]),
        &BTreeMap::from([(String::new(), BTreeSet::new())]),
        &BTreeMap::new(),
        None,
        None,
    );
    assert_eq!(
        plan.classify(&Event::new("/repo".into(), Kind::Directory)),
        Some(Action::Config)
    );
}

#[test]
fn a_later_listing_of_a_directory_cannot_hide_a_change_between_the_listings() {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    for names in [vec!["kept.css"], vec!["kept.css", "new.css"]] {
        let names = names.into_iter().map(String::from).collect();
        plan.resolution(
            &BTreeSet::new(),
            &BTreeMap::from([("styles".into(), names)]),
            &BTreeMap::new(),
            None,
            None,
        );
    }
    let written = |name: &str| {
        plan.classify(&Event::new(
            Path::new("/repo/styles").join(name),
            Kind::File,
        ))
    };
    assert_eq!(written("kept.css"), None);
    assert_eq!(written("new.css"), Some(Action::Rebuild));
}

#[test]
fn a_blocking_file_has_no_action_and_an_entry_at_it_or_above_can_replace_it() {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    let file = Path::new("/repo/shared/notes");
    plan.block(&BTreeSet::from([file.into()]));
    assert!(plan.targets().contains(file));
    for (path, kind, replaced) in [
        ("shared/notes", Kind::File, false),
        ("shared/notes", Kind::Membership, true),
        ("shared/notes", Kind::Directory, true),
        ("shared", Kind::Directory, true),
        ("shared/other", Kind::Directory, false),
        ("shared/notes/below", Kind::Membership, false),
    ] {
        let path = Path::new("/repo").join(path);
        let event = Event::new(path, kind);
        assert_eq!(plan.classify(&event), None, "{event:?}");
        assert_eq!(
            plan.replaced(&event).next().is_some(),
            replaced,
            "{event:?}"
        );
    }
}
