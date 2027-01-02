//! Serve follows a link between the written path of a reported folder and its real path, and a plugin
//! or a program that moves such a link again and again does not start a loop.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::os::unix::fs::symlink;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::types::RenderGenerationMock;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::event::{Action, Kind};
use mokly_watch::plan::Limit;
use unimock::{MockFn, Unimock, matching};

use super::{inputs, ways};
use crate::serve_watch::serve_watch_tests::{catalogue, prepared};
use crate::serve_watch_files::Observers;
use crate::serve_watch_plan::PlanRecord;
use crate::serve_watch_state;
use crate::serve_watch_ways::serve_watch_ways_tests::{Project, project};

const MIDDLE: &str = "links/cur";
const REPORTED: &str = "rules/set";

/// A repository with `rules/set`, which leads to `links/cur` and then to `v1`. The plugin of its good
/// build reported `path`.
fn linked(gap: &'static str, path: &str) -> Project {
    let project = project(gap);
    link(&project, REPORTED, "../links/cur");
    let hour = Duration::from_secs(3600);
    for folder in ["rules", "links"] {
        let folder = fs::File::open(project.at(folder)).unwrap();
        folder.set_modified(project.files.now() - hour).unwrap();
    }
    adopt(&project, path);
    assert_eq!(project.drained(), None);
    project
}

fn link(project: &Project, at: &str, target: &str) {
    let at = project.at(at);
    fs::create_dir_all(at.parent().unwrap()).unwrap();
    let _ = fs::remove_file(&at);
    symlink(target, at).unwrap();
}

fn folder(path: &str) -> DirectoryDependency {
    DirectoryDependency {
        path: path.into(),
        glob: "**/*.txt".into(),
        origin: PluginInput {
            plugin: "rules".into(),
            stylesheet: "app/view.css".into(),
            import: None,
        },
    }
}

fn begin(project: &Project) {
    serve_watch_state::begin(&project.state, &project.files);
}

/// Serve adopts a good build whose plugin reported `path`.
fn adopt(project: &Project, path: &str) {
    let generation = Unimock::new((
        RenderGenerationMock::catalogue
            .some_call(matching!())
            .returns(catalogue()),
        RenderGenerationMock::stylesheet_directories
            .each_call(matching!())
            .returns(vec![folder(path)]),
        RenderGenerationMock::watch_files
            .each_call(matching!())
            .returns(BTreeSet::new()),
    ));
    let mut prepared = prepared("specs", generation);
    prepared.config.repo_root.clone_from(&project.root);
    let root = &mut prepared.config.roots[0];
    root.directory = project.at("specs");
    root.identity = project.at("specs");
    let record = PlanRecord::new(inputs(&prepared, &project.state, &project.files)).unwrap();
    let now = project.files.now();
    let mut state = project.state.lock().unwrap();
    state.plan = record.plan;
    state.failed = false;
    state.repairs = None;
    state.ways = None;
    state.moves.end(now);
    state.ended = true;
}

/// The plugin reported `path`, and then its build failed.
fn fail(project: &Project, path: &str) {
    let lookups = CompileLookups {
        inputs: WatchInputs::default(),
        reported: BTreeSet::from([folder(path)]),
        reads: Arc::new(ReadStates::new(Arc::new(WorkingTree))),
    };
    serve_watch_state::failed(&project.state, Some(&lookups), &[], &project.files);
}

fn middle(project: &Project) -> Option<Action> {
    project.action(MIDDLE, Kind::Membership)
}

#[test]
fn only_a_folder_with_a_link_between_its_two_paths_gets_a_way() {
    let project = linked("nowhere", "v1");
    fs::create_dir(project.at("v1/below")).unwrap();
    let places = |path: &str| {
        let ways = ways([&folder(path)], &project.root, &project.files);
        assert!(ways.values().all(|way| way.limit == Limit::Shared));
        let places = ways.into_values().flat_map(|way| way.places.into_keys());
        places.collect::<Vec<PathBuf>>()
    };
    let chain = [MIDDLE, REPORTED].map(|place| project.at(place));
    assert_eq!(places(REPORTED), chain);
    assert_eq!(places("rules/set/below"), chain);
    for path in ["v1", MIDDLE, "links/cur/below", "gone"] {
        assert!(places(path).is_empty(), "{path}");
    }
}

#[test]
fn a_moved_middle_link_starts_a_rebuild_and_the_same_link_again_starts_none() {
    let project = linked("nowhere", REPORTED);
    link(&project, MIDDLE, "../v1");
    assert_eq!(middle(&project), None);
    link(&project, MIDDLE, "../v2");
    assert_eq!(middle(&project), Some(Action::Rebuild));
    begin(&project);
    adopt(&project, REPORTED);
    assert_eq!(middle(&project), None, "the build read the new folder");
}

#[test]
fn a_middle_link_that_moves_during_each_good_build_starts_one_more_build() {
    let project = linked("nowhere", REPORTED);
    // The plugin can read its folder before the move.
    let started = ["../v2", "../v1", "../v2"].map(|target| {
        begin(&project);
        link(&project, MIDDLE, target);
        adopt(&project, REPORTED);
        middle(&project)
    });
    assert_eq!(started, [Some(Action::Rebuild), None, None]);
    let mut state = project.state.lock().unwrap();
    state.moves.end(SystemTime::UNIX_EPOCH);
    drop(state);
    fs::write(project.at("links/notes"), "").unwrap();
    let action = project.action("links/notes", Kind::Membership);
    assert_eq!(action, None, "the way is the present one again");
}

#[test]
fn a_middle_link_that_becomes_a_folder_during_a_good_build_starts_one_more_build() {
    let project = linked("nowhere", REPORTED);
    begin(&project);
    fs::remove_file(project.at(MIDDLE)).unwrap();
    fs::create_dir(project.at(MIDDLE)).unwrap();
    adopt(&project, REPORTED);
    assert_eq!(middle(&project), Some(Action::Rebuild));
    begin(&project);
    adopt(&project, REPORTED);
    assert_eq!(middle(&project), None);
}

#[test]
fn after_a_failed_first_report_a_moved_middle_link_starts_a_rebuild() {
    let project = linked("nowhere", "v1");
    begin(&project);
    fail(&project, REPORTED);
    assert_eq!(project.drained(), None);
    let plan = project.state.lock().unwrap().active_plan();
    assert!(plan.targets().contains(&project.at(MIDDLE)));
    link(&project, MIDDLE, "../v2");
    assert_eq!(middle(&project), Some(Action::Rebuild));
}

#[test]
fn a_middle_link_that_moves_during_the_good_build_after_a_failed_first_report_starts_a_rebuild() {
    let project = linked("nowhere", "v1");
    begin(&project);
    fail(&project, REPORTED);
    let started = ["../v2", "../v1"].map(|target| {
        begin(&project);
        link(&project, MIDDLE, target);
        adopt(&project, REPORTED);
        middle(&project)
    });
    assert_eq!(started, [Some(Action::Rebuild), None]);
}

#[test]
fn a_middle_link_that_moves_during_each_failed_build_starts_one_more_build() {
    for (reported, gap) in [("v1", "links"), (REPORTED, "links"), (REPORTED, "nowhere")] {
        let project = linked(gap, reported);
        let started = ["../v2", "../v1", "../v2"].map(|target| {
            begin(&project);
            link(&project, MIDDLE, target);
            fail(&project, REPORTED);
            project.drained()
        });
        let expected = [Some(Action::Rebuild), None, None];
        assert_eq!(started, expected, "{reported} {gap}");
    }
}

#[test]
fn a_program_that_moves_a_link_of_a_new_folder_after_each_build_stops_after_ten() {
    let project = linked("nowhere", "v1");
    let now = project.files.now();
    let rebuilds = (0..15).filter(|run| {
        let (written, middle) = (format!("rules/{run}"), format!("links/{run}"));
        link(&project, &middle, "../v1");
        link(&project, &written, &format!("../{middle}"));
        adopt(&project, &written);
        {
            let mut state = project.state.lock().unwrap();
            state.started = now + Duration::from_secs(*run);
            state.ended = false;
        }
        link(&project, &middle, "../v2");
        project.action(&middle, Kind::Membership).is_some()
    });
    assert_eq!(rebuilds.count(), 10);
}

#[test]
fn a_template_import_of_the_same_folder_keeps_its_way_without_a_limit() {
    let project = linked("nowhere", "v1");
    let written = project.at(REPORTED);
    let way = BTreeMap::from([(written.clone(), project.at("v1"))]);
    let template = crate::serve_watch_ways::ways(&way, &project.files);
    project
        .state
        .lock()
        .unwrap()
        .plan
        .follow_templates(&template);
    begin(&project);
    fail(&project, REPORTED);
    let plan = project.state.lock().unwrap().active_plan();
    assert_eq!(plan.template_ways()[&written].limit, Limit::None);
}
