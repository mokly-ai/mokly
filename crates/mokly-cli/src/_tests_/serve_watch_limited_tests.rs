//! A file that takes a limited place starts a rebuild, and a build that fills such a place in each run
//! does not start a loop.

use std::collections::BTreeSet;
use std::fs;
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::types::RenderGenerationMock;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::event::{Action, Kind};
use unimock::{MockFn, Unimock, matching};

use crate::serve_watch::serve_watch_tests::{catalogue, prepared};
use crate::serve_watch_attempts::Attempts;
use crate::serve_watch_files::Observers;
use crate::serve_watch_folders;
use crate::serve_watch_plan::PlanRecord;
use crate::serve_watch_state;
use crate::serve_watch_ways::serve_watch_ways_tests::{Project, project};

/// A linked copy, whose folder no rule denies.
const COPY: &str = "kit/ui";
const PLACE: &str = "kit/ui/theme.js";

/// A file that the build looked for in a folder at the place.
const BELOW: &str = "kit/ui/theme.js/index.js";

/// Serve ends a build that found no file at the place.
type End = fn(&Project, Arc<ReadStates>);

const ENDS: [End; 2] = [adopt, fail];

/// A repository whose good build found a folder at the place, or no entry.
fn installed(folder: bool) -> Project {
    let project = project("nowhere");
    fs::create_dir_all(project.at(COPY)).unwrap();
    if folder {
        fs::create_dir(project.at(PLACE)).unwrap();
    }
    build(&project, adopt, || ());
    assert_eq!(project.drained(), None);
    project
}

fn named() -> WatchInputs {
    WatchInputs {
        files: BTreeSet::from([PLACE.into(), BELOW.into(), format!("{COPY}/package.json")]),
        ..WatchInputs::default()
    }
}

/// A build that finds no file at the place, and then `write` runs before its `end`.
fn build(project: &Project, end: End, write: impl FnOnce()) {
    build_at(project, PLACE, end, write);
}

fn build_at(project: &Project, place: &str, end: End, write: impl FnOnce()) {
    serve_watch_state::begin(&project.state, &project.files);
    let reads = ReadStates::new(Arc::new(WorkingTree));
    reads.limit(&project.at(place));
    reads.observe(&project.at(BELOW));
    write();
    end(project, Arc::new(reads));
}

fn adopt(project: &Project, reads: Arc<ReadStates>) {
    let generation = Unimock::new((
        RenderGenerationMock::catalogue
            .some_call(matching!())
            .returns(catalogue()),
        RenderGenerationMock::stylesheet_directories
            .each_call(matching!())
            .returns(Vec::new()),
        RenderGenerationMock::stylesheet_resolution
            .each_call(matching!())
            .returns(named()),
        RenderGenerationMock::watch_files
            .each_call(matching!())
            .returns(BTreeSet::new()),
    ));
    let mut prepared = prepared("specs", generation);
    prepared.read_states = Some(reads.clone());
    prepared.config.repo_root.clone_from(&project.root);
    let root = &mut prepared.config.roots[0];
    root.directory = project.at("specs");
    root.identity = project.at("specs");
    let inputs = serve_watch_folders::inputs(&prepared, &project.state, &project.files);
    let record = PlanRecord::new(inputs).unwrap();
    let now = project.files.now();
    let mut state = project.state.lock().unwrap();
    state.plan = record.plan;
    state.reads = Some(reads);
    state.failed = false;
    state.attempts = Attempts::default();
    state.repairs = None;
    state.ways = None;
    state.moves.end(now);
    state.ended = true;
}

fn fail(project: &Project, reads: Arc<ReadStates>) {
    let lookups = CompileLookups {
        inputs: named(),
        reported: BTreeSet::new(),
        reads,
    };
    serve_watch_state::failed(&project.state, Some(&lookups), &[], &project.files);
}

/// The next change comes after the build that began at `started`, whatever the clock of the disk says.
fn rest(project: &Project, started: SystemTime) {
    let mut state = project.state.lock().unwrap();
    state.started = started;
    state.ended = false;
    state.failed = false;
    state.moves.end(SystemTime::UNIX_EPOCH);
}

/// The next change comes after the failed build.
fn rest_failed(project: &Project) {
    project.state.lock().unwrap().ended = false;
}

/// A good build reads the file at the place, so its plan has an exact watch of it.
fn supply(project: &Project) {
    fill(project);
    serve_watch_state::begin(&project.state, &project.files);
    adopt(project, Arc::new(ReadStates::new(Arc::new(WorkingTree))));
}

fn fill(project: &Project) {
    clear(project);
    fs::write(project.at(PLACE), "").unwrap();
}

fn clear(project: &Project) {
    let _ = fs::remove_dir_all(project.at(PLACE));
    let _ = fs::remove_file(project.at(PLACE));
}

fn changed(project: &Project) -> Option<Action> {
    project.action(PLACE, Kind::Membership)
}

#[test]
fn a_file_at_a_limited_place_starts_a_rebuild_and_a_folder_starts_none() {
    for end in ENDS {
        for folder in [true, false] {
            let project = installed(folder);
            build(&project, end, || ());
            clear(&project);
            assert_eq!(changed(&project), None, "no file came");
            fs::create_dir(project.at(PLACE)).unwrap();
            assert_eq!(changed(&project), None, "a folder is no file");
            fill(&project);
            assert_eq!(changed(&project), Some(Action::Rebuild));
        }
    }
}

#[test]
fn a_build_that_fills_a_limited_place_in_each_run_starts_one_more_build() {
    for end in ENDS {
        let project = installed(true);
        let started = [0; 4].map(|_| {
            clear(&project);
            fs::create_dir(project.at(PLACE)).unwrap();
            build(&project, end, || fill(&project));
            changed(&project)
        });
        assert_eq!(started, [Some(Action::Rebuild), None, None, None]);
        clear(&project);
        build(&project, end, || ());
        rest(&project, project.files.now());
        fill(&project);
        assert_eq!(changed(&project), Some(Action::Rebuild), "a later save");
    }
}

#[test]
fn a_failed_build_that_finds_no_file_limits_the_exact_watch_of_the_good_one() {
    let project = installed(false);
    let started = [0; 4].map(|_| {
        supply(&project);
        clear(&project);
        let removed = changed(&project);
        build(&project, fail, || fill(&project));
        (removed, changed(&project))
    });
    let removed = Some(Action::Rebuild);
    assert_eq!(
        started,
        [
            (removed, removed),
            (removed, removed),
            (removed, None),
            (removed, None)
        ]
    );
}

#[test]
fn a_repair_of_the_file_that_the_good_build_read_has_a_count_of_its_own() {
    let project = installed(false);
    let now = project.files.now();
    for run in 0..11 {
        let place = format!("{COPY}/theme-{run}.js");
        build_at(&project, &place, adopt, || ());
        rest(&project, now + Duration::from_secs(run));
        fs::write(project.at(&place), "").unwrap();
        let count = project.action(&place, Kind::Membership).is_some();
        assert_eq!(count, run < 10, "the shared count");
    }
    supply(&project);
    clear(&project);
    fs::create_dir(project.at(PLACE)).unwrap();
    build(&project, fail, || ());
    rest_failed(&project);
    clear(&project);
    assert_eq!(
        changed(&project),
        Some(Action::Rebuild),
        "no folder is there"
    );
    fill(&project);
    assert_eq!(changed(&project), Some(Action::Rebuild), "the file is back");
}

#[test]
fn a_moved_folder_at_a_limited_place_starts_a_rebuild_only_when_an_input_in_it_changed() {
    let project = installed(true);
    fs::write(project.at(BELOW), "").unwrap();
    build(&project, adopt, || ());
    let (place, aside) = (project.at(PLACE), project.at("aside"));
    for _ in 0..3 {
        fs::rename(&place, &aside).unwrap();
        fs::rename(&aside, &place).unwrap();
        assert_eq!(changed(&project), None, "the same file");
    }
    fs::rename(&place, &aside).unwrap();
    assert_eq!(changed(&project), Some(Action::Rebuild), "no file");
}

#[test]
fn a_program_that_fills_a_limited_place_after_each_build_stops_after_ten() {
    for end in ENDS {
        let project = installed(false);
        let now = project.files.now();
        let rebuilds = (0..15).filter(|run| {
            clear(&project);
            build(&project, end, || ());
            rest(&project, now + Duration::from_secs(*run));
            fill(&project);
            changed(&project).is_some()
        });
        assert_eq!(rebuilds.count(), 10);
    }
}

#[test]
fn a_program_that_fills_another_limited_place_after_each_build_stops_after_ten() {
    for end in ENDS {
        let project = installed(false);
        let now = project.files.now();
        let rebuilds = (0..15).filter(|run| {
            let place = format!("{COPY}/theme-{run}.js");
            build_at(&project, &place, end, || ());
            rest(&project, now + Duration::from_secs(*run));
            fs::write(project.at(&place), "").unwrap();
            project.action(&place, Kind::Membership).is_some()
        });
        assert_eq!(rebuilds.count(), 10);
    }
}

#[test]
fn each_file_that_comes_with_the_folder_at_a_limited_place_starts_a_rebuild() {
    let project = installed(false);
    let now = project.files.now();
    for run in 0..15 {
        clear(&project);
        build(&project, adopt, || ());
        rest(&project, now + Duration::from_secs(run));
        fs::create_dir(project.at(PLACE)).unwrap();
        assert_eq!(changed(&project), None, "an empty folder");
        fs::write(project.at(BELOW), "").unwrap();
        assert_eq!(changed(&project), Some(Action::Rebuild), "run {run}");
    }
}
