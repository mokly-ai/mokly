//! The rebuild record numbers each rebuild and keeps the newest failure until a later
//! rebuild succeeds.

use mokly_model::build_state::{BuildDiagnostic, FailedRebuild, Rebuild, RebuildState};

use crate::rebuilds::{MemoryRebuilds, RebuildRecord, RebuildResult, Rebuilds};

fn diagnostic() -> BuildDiagnostic {
    BuildDiagnostic {
        code: "build-invalid".into(),
        text: "[mokly/build-invalid] specs/home.screen.html:1:1: broken".into(),
    }
}

fn rebuild(number: u64, state: RebuildState) -> Option<Rebuild> {
    Some(Rebuild { number, state })
}

fn failed(number: u64) -> Option<FailedRebuild> {
    Some(FailedRebuild {
        number,
        diagnostics: vec![diagnostic()],
    })
}

#[test]
fn each_rebuild_waits_runs_and_ends_under_its_own_number() {
    let rebuilds = MemoryRebuilds::default();
    assert_eq!(rebuilds.record(), RebuildRecord::default());
    let steps: [(&dyn Fn(), Option<Rebuild>); 6] = [
        (&|| rebuilds.waiting(), rebuild(1, RebuildState::Waiting)),
        (&|| rebuilds.waiting(), rebuild(1, RebuildState::Waiting)),
        (&|| rebuilds.running(), rebuild(1, RebuildState::Running)),
        (&|| rebuilds.waiting(), rebuild(1, RebuildState::Running)),
        (
            &|| rebuilds.finished(RebuildResult::Succeeded, false),
            rebuild(1, RebuildState::Succeeded),
        ),
        (&|| rebuilds.waiting(), rebuild(2, RebuildState::Waiting)),
    ];
    for (index, (step, expected)) in steps.into_iter().enumerate() {
        step();
        assert_eq!(rebuilds.record().rebuild, expected, "step {index}");
        assert_eq!(rebuilds.record().failed, None, "step {index}");
    }
}

#[test]
fn a_failure_stays_in_the_record_until_a_later_rebuild_succeeds() {
    let rebuilds = MemoryRebuilds::default();
    rebuilds.waiting();
    rebuilds.running();
    rebuilds.finished(RebuildResult::Failed(vec![diagnostic()]), false);
    assert_eq!(
        rebuilds.record(),
        RebuildRecord {
            rebuild: rebuild(1, RebuildState::Failed),
            failed: failed(1),
        }
    );
    rebuilds.waiting();
    rebuilds.running();
    assert_eq!(
        rebuilds.record(),
        RebuildRecord {
            rebuild: rebuild(2, RebuildState::Running),
            failed: failed(1),
        }
    );
    rebuilds.finished(RebuildResult::Succeeded, false);
    assert_eq!(
        rebuilds.record(),
        RebuildRecord {
            rebuild: rebuild(2, RebuildState::Succeeded),
            failed: None,
        }
    );
}

#[test]
fn a_rebuild_that_ends_with_queued_changes_hands_over_to_the_next_one() {
    let rebuilds = MemoryRebuilds::default();
    rebuilds.waiting();
    rebuilds.running();
    rebuilds.finished(RebuildResult::Failed(vec![diagnostic()]), true);
    assert_eq!(
        rebuilds.record(),
        RebuildRecord {
            rebuild: rebuild(2, RebuildState::Waiting),
            failed: failed(1),
        }
    );
    rebuilds.running();
    rebuilds.finished(RebuildResult::Succeeded, true);
    assert_eq!(
        rebuilds.record(),
        RebuildRecord {
            rebuild: rebuild(3, RebuildState::Waiting),
            failed: None,
        }
    );
}

#[test]
fn an_end_without_a_rebuild_that_waits_or_runs_changes_nothing() {
    let rebuilds = MemoryRebuilds::default();
    rebuilds.finished(RebuildResult::Failed(vec![diagnostic()]), true);
    assert_eq!(rebuilds.record(), RebuildRecord::default());
    rebuilds.running();
    rebuilds.finished(RebuildResult::Succeeded, false);
    rebuilds.finished(RebuildResult::Failed(vec![diagnostic()]), false);
    assert_eq!(
        rebuilds.record(),
        RebuildRecord {
            rebuild: rebuild(1, RebuildState::Succeeded),
            failed: None,
        }
    );
}

#[test]
fn a_request_counts_at_its_sender_and_a_request_during_a_run_starts_the_next_rebuild() {
    let rebuilds = MemoryRebuilds::default();
    let steps: [(&dyn Fn(), Option<Rebuild>); 9] = [
        (&|| rebuilds.requested(), rebuild(1, RebuildState::Waiting)),
        (&|| rebuilds.requested(), rebuild(1, RebuildState::Waiting)),
        (&|| rebuilds.waiting(), rebuild(1, RebuildState::Waiting)),
        (&|| rebuilds.running(), rebuild(1, RebuildState::Running)),
        (&|| rebuilds.requested(), rebuild(1, RebuildState::Running)),
        // The queue read before the end missed the request, so the mark starts rebuild 2.
        (
            &|| rebuilds.finished(RebuildResult::Succeeded, false),
            rebuild(2, RebuildState::Waiting),
        ),
        (&|| rebuilds.running(), rebuild(2, RebuildState::Running)),
        // The end of rebuild 1 used the mark.
        (
            &|| rebuilds.finished(RebuildResult::Succeeded, false),
            rebuild(2, RebuildState::Succeeded),
        ),
        (&|| rebuilds.requested(), rebuild(3, RebuildState::Waiting)),
    ];
    for (index, (step, expected)) in steps.into_iter().enumerate() {
        step();
        assert_eq!(rebuilds.record().rebuild, expected, "step {index}");
    }
}
