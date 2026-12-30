//! Serve sees another file behind a link that a template import matches, and a module that moves such a
//! link in each run does not start a loop.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::os::unix::fs::symlink;

use mokly_catalogue::config_types::{WatchAction, WatchConfig, WatchRule};
use mokly_watch::event::{Action, Kind};

use super::serve_watch_ways_tests::{Project, ruled};
use super::ways;

/// The bundle holds the files of `v1` and `v2`, and `kit/z.js` leads to `v1/a.js`. `beside` tells
/// whether it also holds a file of `kit`, so that each name there is an input.
fn linked(beside: bool, rules: Option<WatchConfig>) -> Project {
    let project = ruled("nowhere", rules);
    fs::create_dir(project.at("kit")).unwrap();
    for folder in ["v1", "v2", "v3", "v4", "v5"] {
        fs::create_dir_all(project.at(folder)).unwrap();
        fs::write(project.at(folder).join("a.js"), folder).unwrap();
    }
    symlink("../v1/a.js", project.at("kit/z.js")).unwrap();
    let files = ["v1/a.js", "v2/a.js"].map(String::from).into();
    let names = BTreeSet::from(["own.js".into(), "z.js".into()]);
    let directories = beside.then(|| ("kit".into(), names));
    let links = BTreeMap::from([(project.at("kit/z.js"), project.at("v1/a.js"))]);
    let directories = directories.into_iter().collect();
    {
        let plan = &mut project.state.lock().unwrap().plan;
        plan.resolution(&files, &directories, &BTreeMap::new(), None, None);
        plan.follow_templates(&ways(&links, &project.files));
    }
    project
}

/// Move the link to the file of `folder` during a rebuild, by a rename of `kit/z.tmp`. Give whether
/// an event of each name starts a rebuild.
fn during(project: &Project, folder: &str) -> [bool; 2] {
    let made = project.at("kit/z.tmp");
    symlink(format!("../{folder}/a.js"), &made).unwrap();
    fs::rename(made, project.at("kit/z.js")).unwrap();
    ["kit/z.tmp", "kit/z.js"].map(|path| {
        project.state.lock().unwrap().ended = true;
        let action = project.action(path, Kind::Membership);
        action == Some(Action::Rebuild)
    })
}

#[test]
fn a_link_that_each_rebuild_moves_counts_once_for_each_bundled_file() {
    for beside in [true, false] {
        let project = linked(beside, None);
        assert_eq!(during(&project, "v2"), [true, false], "{beside}");
        assert_eq!(during(&project, "v2"), [false, false], "{beside}");
        assert_eq!(during(&project, "v3"), [true, false], "{beside}");
        assert_eq!(during(&project, "v4"), [false, false], "{beside}");
        assert_eq!(during(&project, "v5"), [false, false], "{beside}");
        let action = project.action("kit/z.js", Kind::Membership);
        let after = Some(Action::Rebuild);
        assert_eq!(action, after, "a move after the rebuild, {beside}");
    }
}

#[test]
fn another_change_beside_a_moved_link_counts_each_time() {
    let project = linked(true, None);
    for _ in 0..2 {
        during(&project, "v2");
        fs::write(project.at("kit/new.js"), "").unwrap();
        // `own.js` is a file of the bundle that is gone.
        for path in ["kit/new.js", "kit/own.js"] {
            project.state.lock().unwrap().ended = true;
            let action = project.action(path, Kind::Membership);
            assert_eq!(action, Some(Action::Rebuild), "{path}");
        }
        fs::remove_file(project.at("kit/new.js")).unwrap();
    }
    fs::remove_file(project.at("kit/z.js")).unwrap();
    for _ in 0..2 {
        project.state.lock().unwrap().ended = true;
        let action = project.action("kit/z.js", Kind::Membership);
        assert_eq!(action, Some(Action::Rebuild), "the name is gone");
    }
}

fn rule(path: &str, action: WatchAction) -> Option<WatchConfig> {
    Some(WatchConfig {
        debounce_ms: None,
        rules: Some(vec![WatchRule {
            action,
            paths: vec![path.into()],
        }]),
    })
}

#[test]
fn a_reload_rule_leaves_a_moved_link_its_rebuild() {
    for beside in [true, false] {
        let project = linked(beside, rule("kit/z.js", WatchAction::Reload));
        fs::remove_file(project.at("kit/z.js")).unwrap();
        symlink("../v2/a.js", project.at("kit/z.js")).unwrap();
        for expected in [Action::Rebuild, Action::Reload] {
            project.state.lock().unwrap().ended = true;
            let action = project.action("kit/z.js", Kind::File);
            assert_eq!(action, Some(expected), "{beside}");
        }
    }
}

#[test]
fn a_removed_file_of_a_rule_beside_a_moved_link_counts_each_time() {
    for beside in [true, false] {
        let project = linked(beside, rule("kit/*.txt", WatchAction::Rebuild));
        for _ in 0..2 {
            during(&project, "v2");
            project.state.lock().unwrap().ended = true;
            let action = project.action("kit/notes.txt", Kind::Membership);
            assert_eq!(action, Some(Action::Rebuild), "{beside}");
        }
    }
}

#[test]
fn the_same_link_again_leaves_a_later_move_its_rebuild() {
    let project = linked(true, None);
    // The names of the folder are an input, so an event there starts a rebuild also without a move.
    for _ in 0..2 {
        assert_eq!(during(&project, "v1"), [true, true]);
    }
    during(&project, "v2");
    let links = BTreeMap::from([(project.at("kit/z.js"), project.at("v2/a.js"))]);
    let ways = ways(&links, &project.files);
    project.state.lock().unwrap().plan.follow_templates(&ways);
    assert_eq!(during(&project, "v1"), [true, false]);
}

#[test]
fn a_link_to_a_file_that_only_reloads_counts_as_a_link_to_a_new_file() {
    let project = linked(true, None);
    let resources = BTreeSet::from(["v3/a.js".into(), "v4/a.js".into()]);
    project.state.lock().unwrap().plan.resources(&resources);
    assert_eq!(during(&project, "v3"), [true, false]);
    assert_eq!(during(&project, "v4"), [false, false]);
}
