//! The index filter reads records across writes and keeps only requested paths.

use std::io::Write;

use super::IndexPaths;
use crate::command::DEFAULT_OUTPUT_LIMIT;
use crate::error::{Error, Result};
use crate::identity::RepoPath;
use crate::repository::WorkingPathStatus;

fn paths(values: &[&str]) -> Vec<RepoPath> {
    values
        .iter()
        .map(|value| RepoPath::parse(value).unwrap())
        .collect()
}

fn read<'a>(requests: &'a [RepoPath], output: &[u8], chunk: usize) -> Result<IndexPaths<'a>> {
    let mut index = IndexPaths::new(requests.iter());
    for bytes in output.chunks(chunk) {
        if index.write_all(bytes).is_err() {
            break;
        }
    }
    index.finish(Ok(()))
}

#[test]
fn records_give_the_same_status_for_each_write_size() {
    let requests = paths(&[
        "theme/skin.css",
        "vendor/theme/skin.css",
        "vendor/plain/skin.css",
        "theme",
    ]);
    let output = [
        b"100644\ta.css\0".as_slice(),
        b"100644\tbad-\xff\0",
        b"100644\ttheme/skin.css\0",
        b"100644\tvendor/plain\0",
        b"160000\tvendor/theme\0",
        b"160000\tvendor/unrelated\0",
    ]
    .concat();
    for chunk in [1, 7, output.len()] {
        let index = read(&requests, &output, chunk).unwrap();
        assert_eq!(
            requests
                .iter()
                .map(|path| index.status(path))
                .collect::<Vec<_>>(),
            [
                Some(WorkingPathStatus::Tracked),
                Some(WorkingPathStatus::Submodule(
                    RepoPath::parse("vendor/theme").unwrap()
                )),
                None,
                None,
            ],
            "{chunk}"
        );
    }
}

#[test]
fn unrelated_records_above_the_capture_bound_hide_no_status() {
    let requests = paths(&["theme/skin.css"]);
    let mut index = IndexPaths::new(requests.iter());
    let unrelated = format!("100644\t{}\0", "x".repeat(1024 * 1024));
    for _ in 0..=DEFAULT_OUTPUT_LIMIT / unrelated.len() {
        index.write_all(unrelated.as_bytes()).unwrap();
    }
    index.write_all(b"100644\ttheme/skin.css\0").unwrap();
    let index = index.finish(Ok(())).unwrap();

    assert_eq!(index.status(&requests[0]), Some(WorkingPathStatus::Tracked));
}

#[test]
fn malformed_and_unfinished_records_fail() {
    let requests = paths(&["skin.css"]);
    for output in [b"100644 skin.css\0".as_slice(), b"100644\tskin.css"] {
        assert!(matches!(
            read(&requests, output, output.len()).map(|_| ()),
            Err(Error::MalformedOutput)
        ));
    }
}

#[test]
fn a_record_failure_wins_over_the_stream_that_it_stopped() {
    let requests = paths(&["skin.css"]);
    let mut index = IndexPaths::new(requests.iter());
    assert!(index.write_all(b"100644 skin.css\0").is_err());
    assert!(matches!(
        index
            .finish(Err(Error::OutputLimit { limit: 1 }))
            .map(|_| ()),
        Err(Error::MalformedOutput)
    ));
}
