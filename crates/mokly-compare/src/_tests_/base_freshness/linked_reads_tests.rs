//! A kept base is current only while each linked file still gives the result of every read.

use std::fs;
use std::sync::Arc;

use mokly_model::material::digest;
use mokly_source_interface::read_evidence::ReadBaseline;
use unimock::{MockFn, Unimock, matching};

use crate::base_freshness::{
    Freshness, FreshnessChecks, FreshnessRequest, LinkedReads, PreparationInputs,
};
use crate::working_inputs::WorkingInputsMock;

use super::support::{catalogue, checkout, inputs, pinned, selection};

#[test]
fn a_base_that_read_repository_files_through_links_is_current_until_a_path_gives_other_bytes() {
    let directory = tempfile::tempdir().unwrap();
    let file = directory.path().join("data.txt");
    let checks = FreshnessChecks {
        installs: Arc::new(Unimock::new(())),
        working: Arc::new(Unimock::new(
            WorkingInputsMock::read
                .each_call(matching!(_))
                .answers(&|_, _, _, _| Ok(inputs(b"original lock"))),
        )),
    };
    let mut recorded = checks
        .record(checkout(), selection(), None, &catalogue(&[]))
        .unwrap()
        .unwrap();
    let current = |recorded: &PreparationInputs| {
        let request = FreshnessRequest {
            selected: &pinned(checkout()),
            head: &Unimock::new(()),
            directories: &["node_modules".into()],
            unmapped: &[],
        };
        checks.current(recorded, &request).unwrap()
    };
    fs::write(&file, "first").unwrap();
    recorded.linked_reads.insert(&file, &whole(b"first"));
    assert!(current(&recorded));
    fs::write(&file, "second").unwrap();
    assert!(!current(&recorded));
    fs::remove_file(&file).unwrap();
    assert!(!current(&recorded));

    fs::write(&file, "second").unwrap();
    recorded.linked_reads = LinkedReads::default();
    let capture = recorded.linked_reads.clone();
    capture.insert(&file, &range(1, b"eco", Some(3)));
    assert!(current(&recorded), "a read after the record");
    fs::write(&file, "-eco-").unwrap();
    assert!(current(&recorded), "a change outside the range");
    fs::write(&file, "-ecc-").unwrap();
    assert!(!current(&recorded), "a change in the range");
    fs::write(&file, "-e").unwrap();
    assert!(!current(&recorded), "a shorter file");

    for end in [
        range(5, b"", Some(9)),
        range(1, b"eco-", Some(9)),
        range(1, b"eco-", None),
    ] {
        fs::write(&file, "-eco-").unwrap();
        recorded.linked_reads = LinkedReads::default();
        recorded.linked_reads.insert(&file, &end);
        assert!(current(&recorded), "the same end of {end:?}");
        fs::write(&file, "-eco-more").unwrap();
        assert!(!current(&recorded), "a later end of {end:?}");
    }
    recorded.linked_reads.insert(&file, &whole(b"-eco-more"));
    assert!(!current(&recorded), "reads that disagreed");
}

fn whole(bytes: &[u8]) -> ReadBaseline {
    ReadBaseline::Late(digest(bytes))
}

fn range(offset: u64, bytes: &[u8], requested: Option<u64>) -> ReadBaseline {
    ReadBaseline::ObservedRange {
        offset,
        length: bytes.len() as u64,
        requested,
        digest: digest(bytes),
        identity: None,
    }
}
