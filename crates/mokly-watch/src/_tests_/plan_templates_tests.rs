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
fn only_an_event_with_another_match_or_folder_changes_a_template_import() {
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
        ("library", Kind::Directory, FOLDER, true),
        ("library", Kind::File, FOLDER, false),
        ("library", Kind::Membership, NONE, false),
        ("library/other", Kind::Directory, FOLDER, false),
    ] {
        let event = Event::new(Path::new("/repo").join(path), kind);
        let start = plan.matched_anew(&event, |_| now);
        let expected = changes.then_some(Path::new(START));
        assert_eq!(start, expected, "{path} {kind:?} {now:?}");
    }
}

#[test]
fn a_folder_that_only_a_template_import_reads_is_no_other_input() {
    let mut plan = plan();
    let kit = Path::new(START);
    assert!(plan.leads_to_template(Path::new("/repo/library")));
    assert!(!plan.leads_to_template(&kit.join("c/d")));
    assert!(plan.only_template(kit));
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
