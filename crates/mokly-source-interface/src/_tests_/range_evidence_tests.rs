//! Range verification retains byte boundaries and streams once for all ranges.

use std::collections::BTreeSet;
use std::io::{self, Cursor, Read};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use sha2::{Digest, Sha256};
use unimock::{MockFn, Unimock, matching};

use crate::range_evidence::verify;
use crate::read_evidence::ReadBaseline;
use crate::stream::{OpenedSource, SourceStream};
use crate::tree::SourceTreeMock;

fn digest(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn range(offset: u64, bytes: &[u8], requested: Option<u64>) -> ReadBaseline {
    ReadBaseline::ObservedRange {
        identity: None,
        offset,
        length: bytes.len() as u64,
        requested,
        digest: digest(bytes),
    }
}

fn check(bytes: &[u8], ranges: BTreeSet<ReadBaseline>) -> bool {
    let raw = bytes.to_vec();
    let tree = Unimock::new(
        SourceTreeMock::open_stream
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let source: Box<dyn SourceStream> = Box::new(OpenedSource {
                    reader: Box::new(Cursor::new(raw.clone())),
                    length: raw.len() as u64,
                });
                Ok(source)
            })),
    );
    verify(&tree, Path::new("/file"), &ranges, &digest(bytes))
}

#[test]
fn overlaps_conflicting_versions_short_files_and_eof_keep_their_meaning() {
    assert!(check(
        b"abcdef",
        BTreeSet::from([
            range(0, b"abc", Some(3)),
            range(1, b"bcd", Some(3)),
            range(6, b"", Some(3))
        ])
    ));
    assert!(check(
        b"abcXYZ",
        BTreeSet::from([range(0, b"abc", Some(3))])
    ));
    assert!(check(b"abc", BTreeSet::from([range(9, b"", Some(3))])));
    assert!(!check(
        b"abcdef",
        BTreeSet::from([range(0, b"abc", Some(3)), range(0, b"xyz", Some(3))])
    ));
    assert!(!check(b"ab", BTreeSet::from([range(0, b"abc", Some(3))])));
    assert!(check(b"abc", BTreeSet::from([range(0, b"abc", None)])));
    assert!(!check(b"abcd", BTreeSet::from([range(0, b"abc", None)])));
    assert!(check(b"abc", BTreeSet::from([range(1, b"bc", Some(9))])));
    assert!(!check(b"abcd", BTreeSet::from([range(1, b"bc", Some(9))])));
}

struct Counted {
    bytes: Cursor<Vec<u8>>,
    reads: Arc<AtomicUsize>,
}
impl Read for Counted {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        self.reads.fetch_add(1, Ordering::Relaxed);
        self.bytes.read(buffer)
    }
}

#[test]
fn range_checks_share_one_stream_and_linear_byte_reads() {
    let mut counts = Vec::new();
    for size in [4, 16] {
        let bytes = vec![b'x'; size * 64 * 1024];
        let ranges = (0..size)
            .map(|index| {
                range(
                    (index * 64 * 1024) as u64,
                    &bytes[index * 64 * 1024..(index + 1) * 64 * 1024],
                    Some(64 * 1024),
                )
            })
            .collect();
        let reads = Arc::new(AtomicUsize::new(0));
        let raw = bytes.clone();
        let observed = reads.clone();
        let tree = Unimock::new(
            SourceTreeMock::open_stream
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    let source: Box<dyn SourceStream> = Box::new(OpenedSource {
                        length: raw.len() as u64,
                        reader: Box::new(Counted {
                            bytes: Cursor::new(raw.clone()),
                            reads: observed.clone(),
                        }),
                    });
                    Ok(source)
                })),
        );
        assert!(verify(&tree, Path::new("/file"), &ranges, &digest(&bytes)));
        counts.push(reads.load(Ordering::Relaxed));
    }
    assert!(counts[0] > 0);
    assert!(counts[1] * 2 <= counts[0] * 9);
}
