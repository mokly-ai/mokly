//! Ready Changes precede normal output installation, and the accepted warnings follow it.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::review::ReviewResultV8;
use mokly_model::snapshot::CatalogueChangeSnapshotV4;
use unimock::Unimock;

use crate::build::BuildChanges;
use crate::static_build::{Request, StaticBuild};

use super::mocks::mocks;
use super::support::{Case, config, options};

pub(super) fn changes() -> BuildChanges {
    BuildChanges::Ready(Arc::new(ComparisonResult {
        resource_work: Default::default(),
        affected_lookups: 0,
        affected_complete: true,
        warnings: vec![],
        review: ReviewResultV8 {
            schema_version: 8,
            base_commit: "a".repeat(40),
            entries: vec![],
            affected: vec![],
            diagnostics: vec![],
        },
        snapshot: CatalogueChangeSnapshotV4 {
            schema_version: 4,
            base_ref: "base".into(),
            base_commit: "a".repeat(40),
            changed_entries: vec![],
            moved_entries: vec![],
            removed_entries: vec![],
        },
        entries: vec![],
        pairing: Default::default(),
        counts: Default::default(),
        before: Arc::new(Unimock::new(())),
        after: Arc::new(Unimock::new(())),
    }))
}

#[test]
fn accepted_warnings_follow_ready_changes_and_output_installation() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let (builder, mut transaction) = mocks(
        Case {
            ready: true,
            warnings: true,
            ..Default::default()
        },
        events.clone(),
    );
    let config = config();
    let mut options = options();
    options.no_changes = false;
    let result = builder.build(
        Request {
            cwd: Path::new("/repo"),
            config: &config,
            options: &options,
            viewer: vec![],
            publication: None,
        },
        &mut transaction,
    );
    assert!(result.is_ok(), "{result:?}");
    let events = events.lock().unwrap();
    assert_eq!(
        *events,
        [
            "fingerprint",
            "render",
            "protect",
            "stage",
            "release-idle",
            "changes",
            "assemble",
            "verify",
            "verify-base",
            "signals",
            "cancelled",
            "stop",
            "install",
            "warnings"
        ]
    );
}

#[test]
fn a_base_change_after_ready_changes_installs_nothing() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let (builder, mut transaction) = mocks(
        Case {
            ready: true,
            fail: "verify-base",
            ..Default::default()
        },
        events.clone(),
    );
    let config = config();
    let mut options = options();
    options.no_changes = false;
    let result = builder.build(
        Request {
            cwd: Path::new("/repo"),
            config: &config,
            options: &options,
            viewer: vec![],
            publication: None,
        },
        &mut transaction,
    );
    assert!(result.is_err());
    let events = events.lock().unwrap();
    assert!(events.ends_with(&["verify-base", "signals", "cancelled", "stop", "abandon"]));
}

#[test]
fn only_a_completed_view_pass_releases_idle_sidecars_before_assembly() {
    for (ready, expected) in [
        (
            true,
            ["stage", "release-idle", "changes", "assemble"].as_slice(),
        ),
        (false, ["stage", "assemble"].as_slice()),
    ] {
        let events = Arc::new(Mutex::new(Vec::new()));
        let (builder, mut transaction) = mocks(
            Case {
                ready,
                ..Default::default()
            },
            events.clone(),
        );
        let config = config();
        let mut options = options();
        options.no_changes = !ready;
        builder
            .build(
                Request {
                    cwd: Path::new("/repo"),
                    config: &config,
                    options: &options,
                    viewer: vec![],
                    publication: None,
                },
                &mut transaction,
            )
            .unwrap();
        let events = events.lock().unwrap();
        let stage = events.iter().position(|event| *event == "stage").unwrap();
        let assemble = events
            .iter()
            .position(|event| *event == "assemble")
            .unwrap();
        assert_eq!(&events[stage..=assemble], expected, "pass views = {ready}");
    }
}
