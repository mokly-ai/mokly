//! The writes of `main.*` start rebuilds only until they settle.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_sidecar::storybook::{MainLoad, WrittenFile};
use mokly_source_interface::read_states::FileState;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::plan::Plan;
use unimock::{MockFn, Unimock, matching};

use super::{MainLoads, Origin};
use crate::serve_main_limits::REBUILD_LIMIT;
use crate::serve_watch::serve_watch_tests::config;
use crate::serve_watch_files::ObserversMock;

pub(super) const COUNT: &str = "data/count.txt";
const INPUTS: [&str; 3] = [COUNT, "data/title.txt", ".storybook/main.mjs"];

/// A Serve with one `main.*`, whose files hold only a text.
pub(super) struct Lab {
    pub(super) root: PathBuf,
    pub(super) loads: MainLoads,
    pub(super) plan: Plan,
    pub(super) files: Arc<Mutex<BTreeMap<PathBuf, String>>>,
}

fn state(text: &str) -> FileState {
    FileState::new("1:1", text.len() as u64, 100)
}

impl Lab {
    pub(super) fn new() -> Self {
        // The record resolves the links of the source root.
        let root = dunce::canonicalize(env!("CARGO_MANIFEST_DIR")).unwrap();
        let mut config = config("specs");
        config.repo_root = root.clone();
        config.file = root.join("mokly.config.json");
        config.roots[0].directory = root.join("specs");
        config.roots[0].identity = root.join("specs");
        let inputs = INPUTS.map(String::from);
        Self {
            loads: MainLoads::default(),
            plan: Plan::new(&config, &inputs, &[], &BTreeSet::new()).unwrap(),
            files: Arc::default(),
            root,
        }
    }

    pub(super) fn write(&self, path: &str, text: &str) {
        let mut files = self.files.lock().unwrap();
        files.insert(self.root.join(path), text.into());
    }

    pub(super) fn read(&self, path: &str) -> Option<String> {
        self.files
            .lock()
            .unwrap()
            .get(&self.root.join(path))
            .cloned()
    }

    /// A load that found `before` in `path` leaves it with its present text.
    pub(super) fn left(&self, path: &str, before: Option<&str>) {
        let digest = self.read(path);
        let state = digest
            .as_deref()
            .map(|text| format!("1:1:{}:100", text.len()));
        let path = path.into();
        self.load(
            before,
            vec![WrittenFile {
                path,
                digest,
                state,
            }],
        );
    }

    /// A load that found `before` in the count.
    pub(super) fn load(&self, before: Option<&str>, written: Vec<WrittenFile>) {
        let read = |input: &str| match input {
            COUNT => before.map(|text| Some(text.into())).into_iter().collect(),
            _ => Vec::new(),
        };
        self.loads.record(&MainLoad {
            source_root: self.root.to_str().unwrap().into(),
            inputs: INPUTS.map(|input| (input.into(), read(input))).into(),
            written,
            ..MainLoad::default()
        });
    }

    fn observers(&self) -> Unimock {
        let files = self.files.clone();
        Unimock::new(
            ObserversMock::holds
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(
                    move |_, path: &Path, left: Option<&FileState>, digest: Option<&str>| {
                        let files = files.lock().unwrap();
                        let text = files.get(path).map(String::as_str);
                        text == digest && text.map(state).as_ref() == left
                    },
                )),
        )
        .no_verify_in_drop()
    }

    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&self, first: bool) {
        self.loads.begin(first, &self.observers());
    }

    pub(super) fn origin(&self, path: &str, kind: Kind) -> Option<Origin> {
        let event = Event::new(self.root.join(path), kind);
        self.loads.origin(&event, &self.plan, &self.observers())
    }

    /// Take the change of `path`, and say whether it starts a rebuild.
    pub(super) fn takes(&self, path: &str) -> bool {
        self.takes_as(path, Action::Rebuild)
    }

    pub(super) fn takes_as(&self, path: &str, action: Action) -> bool {
        let origin = self.origin(path, Kind::File);
        if let Some(origin) = origin {
            self.loads.starts(&self.root.join(path), action, origin);
        }
        origin.is_some()
    }

    /// Rebuild until no write of `main.*` starts the next rebuild. Each load writes what `next`
    /// makes of the text that it read. Give the number of rebuilds.
    pub(super) fn rebuilds(&self, next: impl Fn(&str) -> String) -> u32 {
        for count in 1..100 {
            self.begin(true);
            let before = self.read(COUNT).unwrap_or_default();
            self.write(COUNT, &next(&before));
            self.left(COUNT, Some(&before));
            if !self.takes(COUNT) {
                return count;
            }
        }
        panic!("the rebuilds never end")
    }

    pub(super) fn edit(&self, path: &str, text: &str) {
        self.write(path, text);
        assert!(self.takes(path), "an edit of {path} starts a rebuild");
    }
}

/// Count up to `last`.
pub(super) fn count(last: u32) -> impl Fn(&str) -> String {
    move |text| last.min(text.parse::<u32>().unwrap_or(0) + 1).to_string()
}

#[test]
fn a_text_that_stays_the_same_starts_no_second_rebuild() {
    let lab = Lab::new();
    let same = |_: &str| "same".to_owned();
    assert_eq!(lab.rebuilds(same), 2, "the first load changed the text");
    lab.edit("specs/page.html", "page");
    assert_eq!(lab.rebuilds(same), 1);
    lab.edit(COUNT, "person");
    assert_eq!(lab.rebuilds(same), 2, "the load read the text of a person");
}

#[test]
fn a_text_that_settles_starts_each_rebuild_that_it_needs() {
    for last in 1..REBUILD_LIMIT {
        let lab = Lab::new();
        assert_eq!(lab.rebuilds(count(last)), last + 1);
        assert_eq!(lab.read(COUNT), Some(last.to_string()));
        lab.edit("specs/page.html", "page");
        assert_eq!(lab.rebuilds(count(last)), 1);
    }
}

#[test]
fn a_text_that_never_settles_ends_until_an_input_of_main_changes() {
    let lab = Lab::new();
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    lab.edit("specs/page.html", "page");
    assert_eq!(lab.rebuilds(count(u32::MAX)), 1, "a page changes no input");
    lab.edit("data/title.txt", "title");
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    lab.edit(COUNT, "0");
    assert_eq!(lab.rebuilds(count(3)), 4, "the text settles now");
}

#[test]
fn two_files_that_change_in_turn_end_at_their_own_limits() {
    let lab = Lab::new();
    for rebuild in 1..REBUILD_LIMIT * 2 {
        let file = [COUNT, "data/title.txt"][usize::from(rebuild % 2 == 0)];
        lab.begin(true);
        lab.write(file, &rebuild.to_string());
        lab.left(file, None);
        assert_eq!(lab.takes(file), rebuild < REBUILD_LIMIT * 2 - 1);
    }
}

#[test]
fn two_loads_and_two_preparations_of_one_rebuild_count_once() {
    let lab = Lab::new();
    for rebuild in 1..=REBUILD_LIMIT {
        for first in [true, false] {
            lab.begin(first);
            for (read, text) in [("b", "a"), ("a", "b")] {
                lab.write(COUNT, text);
                lab.left(COUNT, Some(read));
            }
        }
        assert_eq!(lab.takes(COUNT), rebuild < REBUILD_LIMIT, "{rebuild}");
    }
}

#[test]
fn a_load_of_the_base_keeps_the_counts_of_the_head() {
    let lab = Lab::new();
    assert_eq!(lab.rebuilds(count(u32::MAX)), REBUILD_LIMIT);
    lab.begin(true);
    for (read, digest) in [("a", "b"), ("c", "d")] {
        lab.loads.record(&MainLoad {
            source_root: lab.root.join("src").to_str().unwrap().into(),
            inputs: [(COUNT.into(), vec![Some(read.into())])].into(),
            written: vec![WrittenFile {
                path: COUNT.into(),
                digest: Some(digest.into()),
                state: None,
            }],
            ..MainLoad::default()
        });
    }
    assert_eq!(lab.rebuilds(count(u32::MAX)), 1);
}

#[test]
fn a_folder_is_a_write_only_when_it_leads_to_written_files_alone() {
    let lab = Lab::new();
    lab.write(COUNT, "same");
    let folder = || lab.origin("data", Kind::Directory);
    let settled = |path| {
        for _ in 0..2 {
            lab.begin(true);
            lab.left(path, lab.read(path).as_deref());
        }
    };
    settled(COUNT);
    assert_eq!(folder(), Some(Origin::Edit), "the title is not written");
    lab.write("data/title.txt", "title");
    settled("data/title.txt");
    settled(COUNT);
    assert_eq!(folder(), None);
    lab.write("data/title.txt", "a person");
    assert_eq!(folder(), Some(Origin::Edit));
}
