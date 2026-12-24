//! Physical records match only the state that they record, and failed reads never match.

use std::collections::BTreeMap;
use std::io::{self, ErrorKind};

use mokly_sidecar::compiled::{PhysicalInput, ReuseEvidence, UncapturedEvidence};
use mokly_source_interface::error::SourceError;
use unimock::{MockFn, Unimock, matching};

use crate::physical_inputs::{PhysicalInputsMock, current, marked_current};

#[test]
fn read_errors_reject_recorded_absence_and_incomplete_records_never_read() {
    let mut evidence = ReuseEvidence {
        uncaptured: None,
        durable: true,
        complete: true,
        inputs: BTreeMap::from([("/outside/jsconfig.json".into(), PhysicalInput::Absent)]),
    };
    let reader = Unimock::new(
        PhysicalInputsMock::matches
            .some_call(matching!(_, _))
            .returns(Err(SourceError::Io {
                operation: "read",
                path: "/outside/jsconfig.json".into(),
                source: io::Error::from(ErrorKind::PermissionDenied),
            })),
    );
    assert!(!current(&evidence, &reader));
    evidence.complete = false;
    assert!(!current(&evidence, &Unimock::new(())));
}

#[test]
fn folder_files_in_a_marked_record_use_the_same_physical_matcher() {
    let evidence = ReuseEvidence {
        complete: false,
        durable: false,
        uncaptured: Some(UncapturedEvidence::ServeEdit),
        inputs: BTreeMap::from([("/pkg/missing.ts".into(), PhysicalInput::Absent)]),
    };
    let reader = Unimock::new(
        PhysicalInputsMock::matches
            .some_call(matching!(_, _))
            .returns(Ok(true)),
    );
    assert!(marked_current(&evidence, &reader));
    assert!(!current(&evidence, &Unimock::new(())));
}

#[test]
fn only_a_marked_link_beside_its_absent_target_is_read_as_dangling() {
    let link = || PhysicalInput::Link {
        target: "/pkg/target.ts".into(),
    };
    let marked = |inputs| ReuseEvidence {
        complete: false,
        durable: false,
        uncaptured: Some(UncapturedEvidence::ServeEdit),
        inputs,
    };
    let absent = BTreeMap::from([
        ("/pkg/target.ts".into(), PhysicalInput::Absent),
        ("/pkg/value.ts".into(), link()),
    ]);
    let matches = || {
        PhysicalInputsMock::matches
            .each_call(matching!(_, _))
            .answers(&|_, _, expected| Ok(matches!(expected, PhysicalInput::Absent)))
    };
    let dangling = PhysicalInputsMock::dangling
        .some_call(matching!(_))
        .returns(Ok(true));
    assert!(marked_current(
        &marked(absent.clone()),
        &Unimock::new((matches(), dangling))
    ));
    assert!(!marked_current(
        &marked(BTreeMap::from([("/pkg/value.ts".into(), link())])),
        &Unimock::new(matches())
    ));
    let captured = ReuseEvidence {
        complete: true,
        durable: true,
        uncaptured: None,
        inputs: absent,
    };
    assert!(!current(&captured, &Unimock::new(matches())));
}
