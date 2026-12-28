//! The files of a failed sidecar request compare with the states that the sidecar saw.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::methods::ModuleResolution;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::SourceTreeMock;
use unimock::{MockFn, Unimock, matching};

use super::{Reads, inputs};
use crate::side::SideInputs;

#[test]
fn a_file_that_changed_after_the_failed_request_saw_it_counts_as_changed() {
    let states = ReadStates::new(Arc::new(Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok((!path.ends_with("gone.ts")).then(|| FileState::new("1:1", 2, 3)))
            }),
    )));
    let sources = Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| Ok(None)),
    );
    let side = SideInputs {
        source_root: "/repo".into(),
        repository_roots: vec!["/repo".into()],
        module_resolution: ModuleResolution::default(),
        configuration_directory: String::new(),
        context: "head".into(),
        dependency_aliases: BTreeMap::new(),
        vite_inputs: None,
        dependency_roots: Vec::new(),
    };
    let failed = FailedLookups::from([
        ("lib/same.ts".into(), Some("1:1:2:3".into())),
        ("lib/edited.ts".into(), Some("1:1:1:1".into())),
        ("lib/gone.ts".into(), None),
        ("lib/created.ts".into(), None),
    ]);
    let reads = Reads {
        states: &states,
        consumed: None,
        failed: Some(&failed),
        moved: Vec::new(),
        replaced: BTreeSet::new(),
    };
    let watched = inputs(
        failed.keys(),
        Path::new("/repo"),
        &side,
        &sources,
        Some(&reads),
    )
    .unwrap();
    assert!(failed.keys().eq(&watched.files));
    for (file, changed) in [
        ("lib/same.ts", false),
        ("lib/edited.ts", true),
        ("lib/gone.ts", false),
        ("lib/created.ts", true),
    ] {
        assert_eq!(
            states.changed(&Path::new("/repo").join(file)),
            changed,
            "{file}"
        );
    }
}
