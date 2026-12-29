//! The folders of a template import get a watch, and only another match there is a change.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::template_imports::{TemplateFolder, TemplatePattern};

use crate::event::{Event, Kind};
use crate::plan::{Entry, Plan};
use crate::plan_tests::config;

const START: &str = "/repo/library/kit";

/// A plan whose template import reads `library/kit` with its folder `c`. The bundle holds
/// `a.js` of each. The other lookups start in a dependency, outside, and in the output.
pub(crate) fn plan() -> Plan {
    let folder = |below: &str, folders: &[&str]| TemplateFolder {
        start: START.into(),
        below: below.into(),
        pattern: Arc::new(TemplatePattern::new(r"^(?:[^/]*(?:/|$))*[^/]*\.js$", true)),
        files: ["a.js".into()].into(),
        folders: folders.iter().map(|name| (*name).into()).collect(),
    };
    let folders = BTreeMap::from([
        ("library/kit".into(), vec![folder("", &["c"])]),
        ("library/kit/c".into(), vec![folder("c/", &[])]),
        ("/deps/node_modules/kit".into(), vec![folder("", &[])]),
        ("/escaped/kit".into(), vec![folder("", &[])]),
        ("mokly-static/kit".into(), vec![folder("", &[])]),
    ]);
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    plan.templates(
        &folders,
        &BTreeMap::from([("/deps/node_modules/kit".into(), "/deps/node_modules".into())]),
        Some(Path::new("/cache")),
        None,
    );
    plan
}

#[test]
fn each_admitted_folder_of_a_template_import_is_a_target() {
    let targets = plan().targets();
    for (folder, target) in [
        ("/repo/library/kit", true),
        ("/repo/library/kit/c", true),
        ("/deps/node_modules/kit", true),
        ("/escaped/kit", false),
        ("/repo/mokly-static/kit", false),
    ] {
        assert_eq!(targets.contains(Path::new(folder)), target, "{folder}");
    }
}

#[test]
fn only_an_event_that_can_give_another_match_changes_a_template_import() {
    const NONE: Entry = Entry {
        file: false,
        folder: false,
    };
    const FILE: Entry = Entry { file: true, ..NONE };
    const FOLDER: Entry = Entry {
        folder: true,
        ..NONE
    };
    let plan = plan();
    for (path, kind, now, changes) in [
        ("library/kit/a.js", Kind::File, FILE, false),
        ("library/kit/a.js", Kind::Membership, FILE, false),
        ("library/kit/a.js", Kind::Membership, NONE, true),
        ("library/kit/b.js", Kind::File, FILE, true),
        ("library/kit/b.js", Kind::Membership, NONE, false),
        ("library/kit/b.txt", Kind::Membership, FILE, false),
        ("library/kit/new", Kind::Directory, FOLDER, true),
        ("library/kit/c/new", Kind::Directory, FOLDER, true),
        ("library/kit/node_modules", Kind::Directory, FOLDER, false),
        ("library/kit/c", Kind::File, FOLDER, false),
        ("library/kit/c", Kind::Directory, FOLDER, true),
        ("library/kit/c", Kind::Membership, NONE, true),
        ("library/kit", Kind::Directory, FOLDER, true),
        ("library/kit", Kind::Membership, NONE, true),
        ("library", Kind::Directory, FOLDER, true),
        ("library", Kind::File, FOLDER, false),
        ("library", Kind::Membership, NONE, true),
        ("library/other", Kind::Directory, FOLDER, false),
    ] {
        let event = Event::new(Path::new("/repo").join(path), kind);
        let starts = plan.matched_anew(&event, |_| now);
        let expected = BTreeSet::from_iter(changes.then_some(Path::new(START)));
        assert_eq!(starts, expected, "{path} {kind:?} {now:?}");
    }
}

#[test]
fn a_folder_that_only_a_template_import_reads_is_no_other_input() {
    let mut plan = plan();
    let kit = Path::new(START);
    assert!(plan.leads_to_template(Path::new("/repo/library")));
    assert!(!plan.leads_to_template(&kit.join("c/d")));
    assert!(plan.only_template(kit));
    assert!(!plan.only_leads_to(Path::new("/repo/library"), &|_| true));
    let file = Event::new(kit.join("b.js"), Kind::Membership);
    assert_eq!(plan.classify(&file), None);
    plan.resolution(
        &BTreeSet::from(["library/kit/a.js".into()]),
        &BTreeMap::new(),
        &BTreeMap::new(),
        None,
        None,
    );
    assert!(!plan.only_template(kit));
    assert!(plan.only_template(&kit.join("c")));
}

#[test]
fn one_event_counts_for_each_lookup_that_it_changes() {
    let mut plan = plan();
    let inner = TemplateFolder {
        start: "/repo/library/kit/c".into(),
        below: String::new(),
        pattern: Arc::new(TemplatePattern::new(r"^[^/]*\.js$", false)),
        files: BTreeSet::new(),
        folders: BTreeSet::new(),
    };
    let mut lookups = plan.template_folders()[Path::new("/repo/library/kit/c")].clone();
    lookups.push(inner);
    let folders = BTreeMap::from([("library/kit/c".into(), lookups)]);
    plan.templates(&folders, &BTreeMap::new(), None, None);
    let event = Event::new("/repo/library/kit/c/b.js".into(), Kind::File);
    let file = Entry {
        file: true,
        folder: false,
    };
    assert_eq!(
        plan.matched_anew(&event, |_| file),
        BTreeSet::from([Path::new(START), Path::new("/repo/library/kit/c")])
    );
}

#[test]
fn a_file_in_place_of_a_template_folder_keeps_the_required_watch_of_its_parent() {
    let mut plan = plan();
    let folder = Path::new(START);
    let parent = Path::new("/repo/library");
    assert!(plan.spares(folder, folder) && plan.spares(folder, parent));
    let mut exact = plan.clone();
    let files = BTreeSet::from(["library/kit".into()]);
    exact.resolution(&files, &BTreeMap::new(), &BTreeMap::new(), None, None);
    assert!(exact.spares(folder, folder) && !exact.spares(folder, parent));
    let names = BTreeMap::from([("library/kit".into(), BTreeSet::new())]);
    plan.resolution(&BTreeSet::new(), &names, &BTreeMap::new(), None, None);
    assert!(!plan.spares(folder, folder));
}
