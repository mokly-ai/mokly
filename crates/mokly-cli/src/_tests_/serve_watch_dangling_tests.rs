//! Serve watches the place that gives a link without a target one, and a build that writes there in
//! each run does not start a loop.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::event::{Action, Kind};

use super::{Names, limited, starts};
use crate::serve_watch_files::Observers;
use crate::serve_watch_moves::Moves;
use crate::serve_watch_state;
use crate::serve_watch_ways::serve_watch_ways_tests::{Project, project};
use crate::serve_watch_ways::ways;

fn link(project: &Project, at: &str, target: &str) {
    let at = project.at(at);
    fs::create_dir_all(at.parent().unwrap()).unwrap();
    symlink(target, at).unwrap();
}

fn save(project: &Project, at: &str) {
    let at = project.at(at);
    fs::create_dir_all(at.parent().unwrap()).unwrap();
    fs::write(at, "").unwrap();
}

/// The names in `named` that start a way. The build found no file at each name of `absent`.
fn started(project: &Project, named: &[&str], absent: &[&str]) -> Vec<String> {
    let names = Names {
        repository: &project.root,
        files: &named.iter().map(ToString::to_string).collect(),
        found: &|_| false,
        absent: &|name, _| absent.contains(&name),
    };
    let starts = starts(&names, &project.files);
    assert!(starts.iter().all(|(written, real)| written == real));
    let below = |path: &PathBuf| path.strip_prefix(&project.root).unwrap().to_owned();
    let names = starts.keys().map(below);
    names.map(|name| name.to_str().unwrap().into()).collect()
}

#[test]
fn only_a_missing_file_behind_a_link_to_a_place_without_a_name_starts_a_way() {
    let project = project("nowhere");
    save(&project, "kit/found.ts");
    save(&project, "real/other.ts");
    link(&project, "kit/link.ts", "../real/theme.ts");
    link(&project, "kit/chain.ts", "link.ts");
    link(&project, "kit/circle.ts", "circle.ts");
    link(&project, "kit/folder", "../gone");
    link(&project, "kit/there", "../real");
    link(&project, "kit/linked.ts", "found.ts");
    let named = [
        "kit/found.ts",
        "kit/missing.ts",
        "gone/missing.ts",
        "kit/link.ts",
        "kit/chain.ts",
        "kit/circle.ts",
        "kit/folder/theme.ts",
        "kit/folder/deep/theme.ts",
        "kit/linked.ts",
        "../outside.ts",
    ];
    let expected = ["kit/chain.ts", "kit/circle.ts", "kit/folder", "kit/link.ts"];
    assert_eq!(started(&project, &named, &[]), expected);
    // The mapping names the real path of this file too, so it has a watch already.
    assert_eq!(started(&project, &["kit/there/part.ts"], &[]), [""; 0]);
}

#[test]
fn a_target_that_came_after_the_lookup_starts_a_way() {
    let project = project("nowhere");
    save(&project, "real/theme.ts");
    link(&project, "kit/link.ts", "../real/theme.ts");
    let name = ["kit/link.ts"];
    assert_eq!(started(&project, &name, &name), name);
    assert_eq!(started(&project, &name, &[]), [""; 0], "the build found it");
    let both = ["kit/link.ts", "real/theme.ts"];
    assert_eq!(started(&project, &both, &both), [""; 0]);
}

/// A failed build that found no file at `name`.
fn fail(project: &Project, name: &str) {
    let reads = ReadStates::new(Arc::new(WorkingTree));
    reads.absent(&project.at(name));
    let lookups = CompileLookups {
        inputs: WatchInputs {
            files: [name.to_owned()].into(),
            ..WatchInputs::default()
        },
        reported: BTreeSet::new(),
        reads: Arc::new(reads),
    };
    serve_watch_state::failed(&project.state, Some(&lookups), &[], &project.files);
    project.state.lock().unwrap().ended = false;
}

type Change = &'static dyn Fn(&Project);

#[test]
fn each_place_on_the_way_of_a_failed_import_starts_a_rebuild() {
    let changes: [(&str, Change); 4] = [
        ("real/theme.ts", &|project| save(project, "real/theme.ts")),
        ("kit/two.ts", &|project| {
            fs::remove_file(project.at("kit/two.ts")).unwrap();
            save(project, "kit/two.ts");
        }),
        ("kit/one.ts", &|project| {
            fs::remove_file(project.at("kit/one.ts")).unwrap();
            save(project, "kit/one.ts");
        }),
        ("real/theme.ts", &|project| {
            fs::create_dir_all(project.at("real/theme.ts")).unwrap();
        }),
    ];
    for (changed, change) in changes {
        let project = project("nowhere");
        save(&project, "real/other.ts");
        link(&project, "kit/two.ts", "../real/theme.ts");
        link(&project, "kit/one.ts", "two.ts");
        fail(&project, "kit/one.ts");
        change(&project);
        let action = project.action(changed, Kind::Membership);
        assert_eq!(action, Some(Action::Rebuild), "{changed}");
    }
}

#[test]
fn a_target_that_came_before_its_first_watch_starts_a_rebuild() {
    for (gap, replayed) in [("real", true), ("nowhere", false)] {
        let project = project(gap);
        save(&project, "real/theme.ts");
        link(&project, "kit/one.ts", "../real/theme.ts");
        fail(&project, "kit/one.ts");
        // The observer of a watched folder gives the event itself.
        assert_eq!(project.drained().is_some(), replayed, "{gap}");
    }
}

#[test]
fn a_target_outside_the_repository_gets_no_watch() {
    let project = project("nowhere");
    link(&project, "kit/one.ts", "../../outside.ts");
    fail(&project, "kit/one.ts");
    let plan = project.state.lock().unwrap().active_plan();
    let ways = plan.template_ways();
    let watched: Vec<_> = plan.places(&ways[&project.at("kit/one.ts")]).collect();
    assert_eq!(watched, [&project.at("kit/one.ts")]);
}

#[test]
fn a_build_that_writes_and_removes_the_target_in_turns_counts_once() {
    let project = project("nowhere");
    save(&project, "real/other.ts");
    link(&project, "kit/one.ts", "../real/theme.ts");
    let written = project.at("kit/one.ts");
    let way = BTreeMap::from([(written.clone(), written)]);
    let follow = |project: &Project| {
        let ways = ways(&way, &project.files);
        project.state.lock().unwrap().plan.follow_templates(&ways);
    };
    let target: &Path = &project.at("real/theme.ts");
    let mut rebuilds = 0;
    for run in 0..6 {
        follow(&project);
        if run % 2 == 0 {
            fs::write(target, "").unwrap();
        } else {
            fs::remove_file(target).unwrap();
        }
        project.state.lock().unwrap().ended = true;
        let action = project.action("real/theme.ts", Kind::Membership);
        rebuilds += usize::from(action == Some(Action::Rebuild));
    }
    assert_eq!(rebuilds, 1);
    fs::write(target, "").unwrap();
    let action = project.action("real/theme.ts", Kind::Membership);
    assert_eq!(action, Some(Action::Rebuild), "a save after the rebuild");
}

#[test]
fn a_program_that_makes_the_target_again_after_each_rebuild_stops_after_ten() {
    let project = project("nowhere");
    save(&project, "real/other.ts");
    link(&project, "kit/one.ts", "../real/theme.ts");
    let way = BTreeMap::from([(project.at("kit/one.ts"), project.at("kit/one.ts"))]);
    let now = project.files.now();
    // The last build read the target, so its removal is the change of an input.
    let rebuilds = |template: bool, times: u64| {
        let ways = limited(&way, |_| template, &project.files);
        project.state.lock().unwrap().plan.follow_templates(&ways);
        let rebuilds = (0..times).map(|run| {
            project.state.lock().unwrap().started = now + Duration::from_secs(run);
            fs::write(project.at("real/theme.ts"), "").unwrap();
            let action = project.action("real/theme.ts", Kind::Membership);
            fs::remove_file(project.at("real/theme.ts")).unwrap();
            usize::from(action == Some(Action::Rebuild))
        });
        rebuilds.sum::<usize>()
    };
    assert_eq!(rebuilds(true, 15), 15, "a template import has no limit");
    assert_eq!(rebuilds(false, 15), 10);
}

#[test]
fn the_count_of_late_changes_starts_again_after_a_pause_without_the_rebuilds() {
    let start = SystemTime::UNIX_EPOCH;
    let at = |second| start + Duration::from_secs(second);
    let way = Path::new("/repo/kit/one.ts");
    let other = Path::new("/repo/kit/two.ts");
    let mut moves = Moves::default();
    assert!((0..10).all(|second| moves.again(way, at(second), at(second))));
    assert!(
        moves.again(way, at(9), at(9)),
        "one rebuild has many events"
    );
    assert!(!moves.again(way, at(10), at(10)));
    assert!(moves.again(other, at(10), at(10)));
    assert!(!moves.again(way, at(10), at(40)));
    assert!(moves.again(way, at(10), at(41)));

    // Each rebuild takes a minute, and the next change comes one second after it.
    let mut moves = Moves::default();
    let slow = (0..15).filter(|run| {
        let counts = moves.again(way, at(61 * run), at(61 * run));
        moves.begin(at(61 * run));
        if run % 2 == 0 {
            moves.end(at(61 * run + 60));
        } else {
            moves.finish(at(61 * run + 60));
        }
        counts
    });
    assert_eq!(slow.count(), 10);
}

#[test]
fn a_failing_build_that_makes_and_removes_the_target_of_an_input_stops() {
    let project = project("nowhere");
    save(&project, "real/other.ts");
    link(&project, "kit/one.ts", "../real/theme.ts");
    let written = project.at("kit/one.ts");
    let way = BTreeMap::from([(written.clone(), written)]);
    let ways = limited(&way, |_| false, &project.files);
    let input = ["kit/one.ts".to_owned()].into();
    let none = (BTreeMap::new(), BTreeMap::new());
    let mut state = project.state.lock().unwrap();
    state.plan.resolution(&input, &none.0, &none.1, None, None);
    state.plan.follow_templates(&ways);
    drop(state);
    let target = project.at("real/theme.ts");
    let run = |_: &u32| {
        serve_watch_state::begin(&project.state, &project.files);
        if target.exists() {
            fs::remove_file(&target).unwrap();
        } else {
            fs::write(&target, "").unwrap();
        }
        serve_watch_state::failed(&project.state, None, &[], &project.files);
        project.drained().is_some()
    };
    // The way with its target and the way without it each count once.
    assert_eq!((0..8).filter(run).count(), 2);
}
