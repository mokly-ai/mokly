//! The record of a path that `main.*` removed ends after ten rebuilds that left the path alone.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_sidecar::storybook::{MainLoad, WrittenFile};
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

/// A rebuild whose load leaves `text` at `path`, or removes it.
fn rebuild(lab: &Lab, path: &str, text: Option<&str>) {
    lab.begin(true);
    lab.files.lock().unwrap().remove(&lab.root.join(path));
    if let Some(text) = text {
        lab.write(path, text);
    }
    lab.left(path, None);
}

/// `rebuilds` rebuilds that edits start, and whose loads change nothing. They read the files of
/// `data`.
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
    rebuild(&lab, path, Some("made"));
    rebuild(&lab, path, None);
    lab
}

#[test]
fn the_record_of_a_removed_path_ends_after_ten_rebuilds_without_it() {
    let lab = removed(REMOVED);
    left_alone(&lab, REBUILD_LIMIT / 2);
    assert!(recorded(&lab).contains("made"));
    rebuild(&lab, REMOVED, None);
    left_alone(&lab, REBUILD_LIMIT);
    assert!(recorded(&lab).contains("made"), "a load removed it again");
    left_alone(&lab, 1);
    assert_eq!(recorded(&lab), BTreeSet::new());
}

#[test]
fn a_removed_path_keeps_its_record_in_the_chain_that_counts_it() {
    let lab = removed(REMOVED);
    assert!(lab.takes(REMOVED));
    // Each of the two files keeps the chain alive up to its own limit.
    for path in ["first/count.txt", "second/count.txt"] {
        for text in 1..REBUILD_LIMIT {
            rebuild(&lab, path, Some(&text.to_string()));
            assert!(lab.takes(path));
        }
    }
    assert!(recorded(&lab).contains("made"));
    lab.begin(true);
    assert!(recorded(&lab).contains("made"), "the chain goes on");
    left_alone(&lab, 2);
    assert!(!recorded(&lab).contains("made"));
}

#[test]
fn a_removed_file_at_the_limit_stays_there_when_it_comes_back() {
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    let chain = |start: u32| {
        let settles = |text: &u32| {
            rebuild(&lab, REMOVED, Some(&text.to_string()));
            !lab.takes(REMOVED)
        };
        (start..start + 100).position(|text| settles(&text))
    };
    assert_eq!(chain(1000), Some(REBUILD_LIMIT as usize - 1));
    rebuild(&lab, REMOVED, None);
    left_alone(&lab, REBUILD_LIMIT * 2);
    assert_eq!(chain(2000), Some(0));
}

#[test]
fn a_removed_folder_at_the_limit_stays_there_when_it_comes_back() {
    let names = |count: u32| vec![("same.stories.tsx".into(), count.to_string())];
    let mut lab = FolderLab::new();
    assert_eq!(lab.rebuilds(names), REBUILD_LIMIT);
    let source_root: String = lab.root.to_str().unwrap().into();
    let gone = WrittenFile {
        path: GEN.into(),
        ..WrittenFile::default()
    };
    for written in std::iter::once(vec![gone]).chain(vec![Vec::new(); 20]) {
        assert!(lab.takes(&[("specs/page.html", Kind::File)]));
        lab.begin();
        lab.remove(GEN);
        lab.loads.record(&MainLoad {
            source_root: source_root.clone(),
            written,
            ..MainLoad::default()
        });
    }
    assert!(lab.takes(&[("specs/page.html", Kind::File)]));
    assert_eq!(lab.rebuilds(|count| names(count + 9000)), 1);
}

#[test]
fn a_path_that_is_there_or_that_loads_read_keeps_its_record() {
    let lab = removed(COUNT);
    rebuild(&lab, "kept/file.txt", Some("made"));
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
        lab.begin(true);
        lab.files.lock().unwrap().clear();
        lab.write(&next, "made");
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
