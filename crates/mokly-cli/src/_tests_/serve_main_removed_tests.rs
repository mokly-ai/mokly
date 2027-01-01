//! The record of a path that `main.*` removed ends after ten rebuilds that left the path alone.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_watch::event::Kind;
use unimock::{MockFn, Unimock, matching};

use super::serve_main_folders_support::{GEN, Lab as FolderLab};
use super::serve_main_loads_tests::{COUNT, Lab, count};
use crate::serve_main_limits::REBUILD_LIMIT;
use crate::serve_watch_files::ObserversMock;

const REMOVED: &str = "made/removed.txt";

/// The folders in which Serve has a record.
fn recorded(lab: &Lab) -> BTreeSet<String> {
    lab.loads.folders().unwrap().known
}

/// A rebuild whose load leaves `path` as it is on the disk.
fn rebuild(lab: &Lab, path: &str) {
    lab.begin(true);
    lab.left(path, None);
}

/// `rebuilds` rebuilds whose loads change nothing. They read the files of `data`.
fn left_alone(lab: &Lab, rebuilds: u32) {
    for _ in 0..rebuilds {
        for first in [true, false] {
            lab.begin(first);
            lab.load(None, Vec::new());
        }
    }
}

/// A Serve whose load made `path`, and whose next load removed it.
fn removed(path: &str) -> Lab {
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    lab.write(path, "made");
    rebuild(&lab, path);
    lab.files.lock().unwrap().clear();
    rebuild(&lab, path);
    lab
}

#[test]
fn the_record_of_a_removed_path_ends_after_ten_rebuilds_without_it() {
    let lab = removed(REMOVED);
    left_alone(&lab, REBUILD_LIMIT);
    assert!(recorded(&lab).contains("made"));
    rebuild(&lab, REMOVED);
    left_alone(&lab, REBUILD_LIMIT);
    assert!(recorded(&lab).contains("made"), "a load removed it again");
    left_alone(&lab, 1);
    assert_eq!(recorded(&lab), BTreeSet::new());
}

#[test]
fn a_path_that_is_there_or_that_loads_read_keeps_its_record() {
    let lab = removed(COUNT);
    lab.write("kept/file.txt", "made");
    rebuild(&lab, "kept/file.txt");
    left_alone(&lab, REBUILD_LIMIT * 2);
    let folders = ["data", "kept"].map(String::from);
    assert_eq!(recorded(&lab), BTreeSet::from(folders));
}

#[test]
fn each_rebuild_looks_at_no_more_than_the_last_removed_names() {
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    let name = |number| format!("made/{number}.txt");
    for number in 1..=REBUILD_LIMIT * 4 {
        let next = name(number);
        lab.files.lock().unwrap().clear();
        lab.write(&next, "made");
        lab.begin(true);
        lab.left(&name(number - 1), None);
        lab.left(&next, None);
    }
    let looks = Arc::new(Mutex::new(Vec::new()));
    let seen = looks.clone();
    let files = Unimock::new(
        ObserversMock::holds
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, path: &Path, _, _| {
                seen.lock().unwrap().push(path.to_owned());
                true
            })),
    );
    lab.loads.begin(true, &files);
    let last = REBUILD_LIMIT * 3 - 1..=REBUILD_LIMIT * 4;
    let mut last: Vec<_> = last.map(|number| lab.root.join(name(number))).collect();
    last.sort();
    assert_eq!(*looks.lock().unwrap(), last);
}

#[test]
fn a_late_event_of_a_removed_path_starts_one_rebuild() {
    let lab = removed(REMOVED);
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    left_alone(&lab, REBUILD_LIMIT + 1);
    assert!(!recorded(&lab).contains("made"));
    for _ in 0..2 {
        assert!(lab.takes(REMOVED));
        assert_eq!(lab.rebuilds(count(u32::MAX)), 1, "the count still ends");
    }
}

#[test]
fn a_late_event_in_a_folder_that_never_settles_brings_no_loop_back() {
    let names = |count: u32| vec![(format!("{count}.stories.tsx"), "same".into())];
    let mut lab = FolderLab::new();
    assert_eq!(lab.rebuilds(names), REBUILD_LIMIT);
    for page in 1..=REBUILD_LIMIT * 2 {
        assert!(lab.takes(&[("specs/page.html", Kind::File)]));
        assert_eq!(lab.rebuilds(|count| names(count + page * 100)), 1);
    }
    let late = format!("{GEN}/1.stories.tsx");
    assert!(lab.takes(&[(&late, Kind::Membership)]));
    assert_eq!(lab.rebuilds(|count| names(count + 9000)), REBUILD_LIMIT);
}

#[test]
fn a_name_that_comes_back_after_its_record_ended_brings_no_loop_back() {
    // Each load removes the last name and makes the next one, and a name comes back after more
    // rebuilds than its record lasts.
    let name = |number: u32| format!("made/{}.txt", number % (REBUILD_LIMIT + 3));
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    let mut number = 0;
    for page in 0..REBUILD_LIMIT * 4 {
        let mut rebuilds = 0;
        loop {
            lab.begin(true);
            let (last, next) = (name(number), name(number + 1));
            number += 1;
            rebuilds += 1;
            lab.files.lock().unwrap().clear();
            lab.write(&next, "same");
            lab.left(&last, None);
            lab.left(&next, None);
            let starts = [last, next].map(|path| lab.takes(&path));
            if starts == [false; 2] {
                break;
            }
            assert!(rebuilds < 100, "the rebuilds never end");
        }
        let limit = if page == 0 { REBUILD_LIMIT } else { 1 };
        assert_eq!(rebuilds, limit, "page {page}");
        lab.edit("specs/page.html", &page.to_string());
    }
}
