//! Failed physical reads cannot match a recorded missing candidate.

use std::collections::BTreeMap;
use std::io::{self, ErrorKind};
use std::path::Path;

use mokly_sidecar::compiled::{PhysicalInput, ReuseEvidence, UncapturedEvidence};
use mokly_source_interface::error::SourceError;
use unimock::{MockFn, Unimock, matching};

use crate::physical_inputs::{
    PhysicalInputs, PhysicalInputsMock, SystemPhysicalInputs, current, marked_current, moved_links,
};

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
fn a_moved_link_gives_its_path_and_the_target_that_it_had() {
    let link = |target: &str| PhysicalInput::Link {
        target: target.into(),
    };
    let evidence = ReuseEvidence {
        uncaptured: None,
        durable: true,
        complete: true,
        inputs: BTreeMap::from([
            ("/modules/absent".into(), PhysicalInput::Absent),
            ("/modules/denied".into(), link("/store/denied")),
            ("/modules/moved".into(), link("/store/one")),
            ("/modules/same".into(), link("/store/same")),
        ]),
    };
    let reader = Unimock::new(
        PhysicalInputsMock::matches
            .each_call(matching!(_, _))
            .answers(&|_, path, _| match path.to_str().unwrap() {
                "/modules/moved" => Ok(false),
                "/modules/same" => Ok(true),
                "/modules/denied" => Err(SourceError::Io {
                    operation: "read",
                    path: path.into(),
                    source: ErrorKind::PermissionDenied.into(),
                }),
                other => panic!("{other} is no link"),
            }),
    );
    assert_eq!(
        moved_links(&evidence, &reader),
        [Path::new("/modules/moved"), Path::new("/store/one")]
    );
}

#[test]
fn a_removed_or_replaced_link_has_another_target_and_only_a_new_directory_leads_on() {
    let temporary = tempfile::tempdir().unwrap();
    let directory = dunce::canonicalize(temporary.path()).unwrap();
    let file = directory.join("file");
    std::fs::write(&file, "").unwrap();
    let matches = |path: &Path, written: Option<&str>| {
        SystemPhysicalInputs
            .matches_link(path, written.map(Path::new))
            .unwrap()
    };
    let removed = directory.join("removed");
    assert_eq!(
        [&removed, &file, &directory]
            .map(|path| [Some("store"), None].map(|written| matches(path, written))),
        [[false, true], [false, true], [false, false]]
    );
}

/// The sidecar records the real path of the entry that ends a way.
#[cfg(unix)]
#[test]
fn an_entry_behind_a_new_link_no_longer_ends_the_way() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let way = root.join("way");
    let ends = |entry: &str| {
        let entry = way.join(entry);
        SystemPhysicalInputs.matches_link(&entry, None).unwrap()
    };
    std::fs::create_dir_all(way.join("deep")).unwrap();
    std::fs::write(way.join("notes"), "").unwrap();
    std::fs::write(way.join("deep/notes"), "").unwrap();
    assert!(ends("notes") && ends("deep/notes"));
    std::fs::rename(&way, root.join("moved")).unwrap();
    std::os::unix::fs::symlink("moved", &way).unwrap();
    assert!(!ends("notes") && !ends("deep/notes"));
    std::fs::remove_dir_all(root.join("moved/deep")).unwrap();
    assert!(!ends("deep/notes"), "the new place has no such folder");
    std::fs::remove_file(&way).unwrap();
    std::os::unix::fs::symlink("absent/target", &way).unwrap();
    assert!(!ends("notes"), "the link leads nowhere yet");
}

#[cfg(unix)]
#[test]
fn a_folder_leads_to_its_real_path_and_a_folder_that_is_gone_to_its_own() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let (link, one, two) = (root.join("link"), root.join("one"), root.join("two"));
    let leads = |directory: &Path| SystemPhysicalInputs.leads_to(&link, directory).unwrap();
    assert!(leads(&link) && !leads(&one));
    for folder in [&one, &two] {
        std::fs::create_dir(folder).unwrap();
    }
    std::os::unix::fs::symlink("one", &link).unwrap();
    assert!(leads(&one) && !leads(&two) && !leads(&link));
    std::fs::remove_file(&link).unwrap();
    std::os::unix::fs::symlink("two", &link).unwrap();
    assert!(leads(&two) && !leads(&one));
}
