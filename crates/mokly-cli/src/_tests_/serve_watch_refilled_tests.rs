//! The exact inputs beside a limited place keep their rebuilds, and no build that fills the place in each
//! run uses them for a loop.

use std::fs;
use std::time::Duration;

use mokly_watch::event::{Action, Kind};

use crate::serve_watch_files::Observers;
use crate::serve_watch_ways::serve_watch_ways_tests::Project;

use super::serve_watch_limited_tests::{
    BELOW, COPY, PLACE, adopt, build, build_at, changed, clear, fail, fill, installed, rest, supply,
};

/// The next change comes after the failed build.
fn rest_failed(project: &Project) {
    project.state.lock().unwrap().ended = false;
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
fn a_build_that_fills_a_limited_place_and_writes_an_input_in_each_run_stops_after_ten() {
    let manifest = format!("{COPY}/package.json");
    for filled in [true, false] {
        let project = installed(true);
        build(&project, adopt, || fill(&project));
        assert_eq!(changed(&project), Some(Action::Rebuild), "the first file");
        let rebuilds = (0..15).filter(|_| {
            clear(&project);
            build(&project, adopt, || {
                fs::write(project.at(&manifest), "{}").unwrap();
                if filled {
                    fill(&project);
                }
            });
            project.action(&manifest, Kind::File).is_some()
        });
        assert_eq!(rebuilds.count(), if filled { 10 } else { 15 });
        rest(&project, project.files.now());
        fs::write(project.at(&manifest), "{ }").unwrap();
        let saved = project.action(&manifest, Kind::File);
        assert_eq!(saved, Some(Action::Rebuild), "a later save");
    }
}
