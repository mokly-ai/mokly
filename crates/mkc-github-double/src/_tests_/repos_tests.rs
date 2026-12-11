//! Pull request, branch and tree reads follow the scenario state.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use serde_json::Value;

use crate::error::Error;
use crate::mode::Mode;
use crate::received::Received;
use crate::recording::Recorded;
use crate::routes::route;

fn read(path: &str) -> Received {
    Received {
        method: "GET".into(),
        path: path.into(),
        body: String::new(),
        accept: Some("application/vnd.github+json".into()),
        api_version: Some("2022-11-28".into()),
        user_agent: Some("Mokly-Cloud-GitHub-App".into()),
        authorization: Some("Bearer token".into()),
    }
}

#[test]
fn the_recorded_pull_request_reflects_the_scenario_and_others_are_absent() {
    let ran = Arc::new(AtomicBool::new(false));
    let hook_ran = ran.clone();
    let mut mode = Mode {
        head_sha: Some("c".repeat(40)),
        fork_pull: true,
        closed_pull: true,
        pull_hook: Some(Box::new(move || hook_ran.store(true, Ordering::SeqCst))),
        ..Mode::default()
    };
    let pull = route(&read("/repos/octocat/Hello-World/pulls/42"), &mut mode).unwrap();
    assert!(ran.load(Ordering::SeqCst));
    assert!(mode.pull_hook.is_none());
    assert_eq!(pull.body["head"]["sha"], "c".repeat(40));
    assert_eq!(pull.body["head"]["repo"]["id"], 999);
    assert_eq!(pull.body["state"], "closed");
    mode.missing_pull_repository = true;
    let deleted = route(&read("/repos/octocat/Hello-World/pulls/42"), &mut mode).unwrap();
    assert!(deleted.body["head"]["repo"].is_null());
    let other = route(&read("/repos/octocat/Hello-World/pulls/7"), &mut mode).unwrap();
    assert_eq!(other.status, 404);
}

#[test]
fn exact_branch_reads_answer_the_requested_branch_by_its_decoded_name() {
    let mut mode = Mode {
        exact_branch_reads: true,
        head_sha: Some("d".repeat(40)),
        ..Mode::default()
    };
    let branch = route(
        &read("/repos/octocat/Hello-World/branches/release%2F2026"),
        &mut mode,
    )
    .unwrap();
    assert_eq!(branch.status, 200);
    assert_eq!(branch.body["name"], "release/2026");
    assert_eq!(branch.body["commit"]["sha"], "d".repeat(40));
}

#[test]
fn a_named_branch_redirects_and_a_branch_status_fails_the_read() {
    let mut mode = Mode {
        branch_name: Some("main".into()),
        ..Mode::default()
    };
    let moved = route(
        &read("/repos/octocat/Hello-World/branches/feature%2Fcatalogue"),
        &mut mode,
    )
    .unwrap();
    assert_eq!(moved.status, 301);
    assert_eq!(
        moved.headers["location"],
        "/repos/octocat/Hello-World/branches/main"
    );
    mode.branch_status = Some(429);
    let limited = route(&read("/repos/octocat/Hello-World/branches/main"), &mut mode).unwrap();
    assert_eq!(limited.status, 429);
    assert_eq!(limited.headers["retry-after"], "1");
    mode.branch_status = Some(503);
    let unavailable = route(&read("/repos/octocat/Hello-World/branches/main"), &mut mode).unwrap();
    assert_eq!(unavailable.status, 503);
    assert!(!unavailable.headers.contains_key("retry-after"));
}

#[test]
fn the_branch_hook_runs_once_with_the_first_branch_read() {
    let ran = Arc::new(AtomicBool::new(false));
    let hook_ran = ran.clone();
    let mut mode = Mode {
        branch_hook: Some(Box::new(move || hook_ran.store(true, Ordering::SeqCst))),
        ..Mode::default()
    };
    route(
        &read("/repos/octocat/Hello-World/branches/feature%2Fcatalogue"),
        &mut mode,
    )
    .unwrap();
    assert!(ran.load(Ordering::SeqCst));
    assert!(mode.branch_hook.is_none());
}

/// The head commit a branch read reports in the current scenario.
fn head(mode: &mut Mode) -> String {
    let branch = route(
        &read("/repos/octocat/Hello-World/branches/feature%2Fcatalogue"),
        mode,
    )
    .unwrap();
    branch.body["commit"]["sha"].as_str().unwrap().to_owned()
}

fn tree_path(commit: &str) -> String {
    format!("/repos/octocat/Hello-World/git/trees/{commit}?recursive=1")
}

#[test]
fn the_head_tree_replays_the_recording_or_the_seeded_blobs() {
    let mut mode = Mode::default();
    let path = tree_path(&head(&mut mode));
    let recorded = route(&read(&path), &mut mode).unwrap();
    assert_eq!(recorded.status, 200);
    assert_eq!(recorded.body, Recorded::Tree.response().unwrap().body);
    mode.tree_paths = Some(vec![
        "mokly.config.json".into(),
        "apps/site/mokly.config.json".into(),
    ]);
    mode.tree_truncated = true;
    let seeded = route(&read(&path), &mut mode).unwrap();
    let entries: Vec<(&str, &str)> = seeded.body["tree"]
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| {
            (
                entry["path"].as_str().unwrap(),
                entry["type"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        entries,
        [
            ("mokly.config.json", "blob"),
            ("apps/site/mokly.config.json", "blob"),
        ]
    );
    assert_eq!(seeded.body["truncated"], Value::Bool(true));
}

#[test]
fn only_a_recursive_read_of_the_scenario_head_answers_a_tree() {
    let mut mode = Mode::default();
    let recorded_head = head(&mut mode);
    mode.head_sha = Some("d".repeat(40));
    assert_eq!(head(&mut mode), "d".repeat(40));
    let current = route(&read(&tree_path(&"d".repeat(40))), &mut mode).unwrap();
    assert_eq!(current.status, 200);
    let previous = route(&read(&tree_path(&recorded_head)), &mut mode).unwrap();
    assert_eq!(previous.status, 404);
    let shallow = format!("/repos/octocat/Hello-World/git/trees/{}", "d".repeat(40));
    assert!(matches!(
        route(&read(&shallow), &mut mode),
        Err(Error::Unrecorded { .. })
    ));
}
