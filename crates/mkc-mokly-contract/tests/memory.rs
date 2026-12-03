//! Allocation regressions for archive paths and bounded JSON artifact decoding.

#![allow(clippy::unwrap_used)]

use std::alloc::System;

use stats_alloc::{INSTRUMENTED_SYSTEM, Region, StatsAlloc};

use mkc_mokly_contract::archive::ArchiveFiles;
use mkc_mokly_contract::error::{ArtifactKind, Error, Limit};
use mkc_mokly_contract::index::CatalogueIndex;
use mkc_mokly_contract::inventory::Inventory;
use mkc_mokly_contract::limits::{Limits, Quotas};
use mkc_mokly_contract::scanned_archive::ScannedArchive;

#[global_allocator]
static GLOBAL: &StatsAlloc<System> = &INSTRUMENTED_SYSTEM;

/// `count` paths of 1,023 bytes and `segments` one-character segments: three
/// base-36 digits of the index, then `a` segments, the fourth padded with `a`
/// to the length.
///
/// Each path is written into one buffer, because a vector of segment strings
/// for each of 20,000 deep paths takes seconds in a debug build.
fn files(count: usize, segments: usize) -> ArchiveFiles {
    let alphabet = b"0123456789abcdefghijklmnopqrstuvwxyz";
    // One-character segments and their separators take 2 * segments - 1 bytes.
    let padding = 1023 - (2 * segments - 1);
    (0..count)
        .map(|index| {
            let mut path = Vec::with_capacity(1023);
            for digit in 0..3 {
                path.push(alphabet[(index / 36_usize.pow(digit as u32)) % 36]);
                path.push(b'/');
            }
            path.resize(path.len() + 1 + padding, b'a');
            for _ in 4..segments {
                path.extend_from_slice(b"/a");
            }
            let path = String::from_utf8(path).unwrap();
            assert_eq!(path.len(), 1023);
            (path, Vec::new().into())
        })
        .collect()
}

#[test]
fn adversarial_allocations_and_retention_are_bounded() {
    structured_version_allocations();
    ignored_changes_allocations();
    path_allocations();
    json_allocations();
}

fn structured_version_allocations() {
    let numbers = "1,".repeat(99_999);
    let document = format!(r#"{{"schemaVersion":[{numbers}1],"files":[]}}"#);
    let region = Region::new(GLOBAL);
    let result = Inventory::parse(document.as_bytes(), Limits::default());
    let stats = region.change();
    assert!(
        matches!(
            result,
            Err(Error::UnsupportedVersion {
                artifact: ArtifactKind::Inventory,
                version: None,
            })
        ),
        "{result:?}"
    );
    assert!(stats.bytes_allocated < 64 * 1024, "{stats:?}");
    println!(
        "100,000 numbers in schemaVersion: {} allocated bytes",
        stats.bytes_allocated
    );
}

fn ignored_changes_allocations() {
    let ignored = "{},".repeat(199_999);
    let document = format!(
        r#"{{"schemaVersion":10,"changesStatus":"disabled","comparisonUrl":null,
        "components":[],"documents":[],"pages":[],"useCases":[],"removedEntries":[],
        "screens":[{{"path":"screen","title":"Screen","views":[],
        "changes":{{"extra":[{ignored}{{}}],"status":"disabled"}}}}]}}"#
    );
    let region = Region::new(GLOBAL);
    let index = CatalogueIndex::parse(document.as_bytes(), Limits::default()).unwrap();
    let stats = region.change();
    assert_eq!(index.current_screens()[0].path, "screen");
    assert!(stats.bytes_allocated < 64 * 1024, "{stats:?}");
    println!(
        "200,000 ignored Changes objects: {} allocated bytes",
        stats.bytes_allocated
    );
}

fn path_allocations() {
    let lower_prefixes = Limits::lowered(Quotas {
        prefixes: 65_536,
        ..Quotas::default()
    });
    for (segments, limits, expected, allocated_maximum) in [
        (512, Limits::default(), Limit::PathSegments, 64 * 1024),
        (64, lower_prefixes, Limit::PrefixCount, 80 * 1024 * 1024),
        (64, Limits::default(), Limit::PrefixCount, 320 * 1024 * 1024),
    ] {
        let files = files(20_000, segments);
        let region = Region::new(GLOBAL);
        let result = ScannedArchive::from_files(files, limits);
        let stats = region.change();
        assert!(matches!(result, Err(Error::TooLarge { limit }) if limit == expected));
        assert!(
            stats.bytes_allocated < allocated_maximum,
            "{segments} segments: {stats:?}"
        );
        println!(
            "20,000 paths, {segments} segments, up to {} prefixes: {} allocated bytes before 413",
            limits.prefixes(),
            stats.bytes_allocated
        );
    }
    let files = files(1_000, 64);
    let region = Region::new(GLOBAL);
    let archive = ScannedArchive::from_files(files, Limits::default()).unwrap();
    let stats = region.change();
    let retained = stats.bytes_allocated - stats.bytes_deallocated;
    assert!(retained < 8 * 1024 * 1024, "{stats:?}");
    assert_eq!(archive.files().len(), 1_000);
    println!("1,000 valid deep paths: {retained} retained index bytes");
}

fn parse(bytes: &[u8], artifact: ArtifactKind) -> Result<(), Error> {
    match artifact {
        ArtifactKind::Inventory => Inventory::parse(bytes, Limits::default()).map(|_| ()),
        ArtifactKind::Index => CatalogueIndex::parse(bytes, Limits::default()).map(|_| ()),
        ArtifactKind::Envelope => unreachable!(),
    }
}

fn measured(bytes: &[u8], artifact: ArtifactKind, limit: Limit, maximum: usize) {
    let region = Region::new(GLOBAL);
    let result = parse(bytes, artifact);
    let stats = region.change();
    assert!(
        matches!(result, Err(Error::TooLarge { limit: actual }) if actual == limit),
        "{result:?}"
    );
    assert!(
        stats.bytes_allocated < maximum,
        "{artifact:?}/{limit:?}: {stats:?}"
    );
    let retained = stats
        .bytes_allocated
        .saturating_sub(stats.bytes_deallocated);
    assert!(retained < 32 * 1024, "{artifact:?}/{limit:?}: {stats:?}");
    println!(
        "{artifact:?}/{limit:?}: input {}, allocated {}, retained {retained}",
        bytes.len(),
        stats.bytes_allocated
    );
}

/// Construct the original multi-million-entry attack without counting input creation.
fn many_files(size: usize, artifact: ArtifactKind) -> Vec<u8> {
    let mut bytes = match artifact {
        ArtifactKind::Index => br#"{"schemaVersion":10,"screens":["#.to_vec(),
        _ => br#"{"schemaVersion":3,"files":["#.to_vec(),
    };
    let entry = br#""a","#;
    let count =
        size.saturating_sub(bytes.len() + 6) / entry.len() + usize::from(bytes.len() + 6 <= size);
    bytes.extend_from_slice(&entry.repeat(count));
    bytes.pop();
    bytes.extend_from_slice(b"]}");
    bytes.resize(size, b' ');
    bytes
}

/// Numeric unique keys reproduce the ignored-field attack; long keys expose String retention.
///
/// The keys are the decimal indexes from zero, padded to `width` digits. An
/// ASCII counter writes them, because formatting millions of keys in a debug
/// build takes seconds.
fn many_keys(size: usize, width: usize, artifact: ArtifactKind) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(size);
    bytes.extend_from_slice(match artifact {
        ArtifactKind::Index => br#"{"schemaVersion":10,"screens":[],"extra":{"#,
        _ => br#"{"schemaVersion":3,"files":[],"extra":{"#,
    });
    let mut digits = vec![b'0'; width.max(1)];
    while bytes.len() + digits.len() + 5 + 2 <= size {
        bytes.push(b'"');
        bytes.extend_from_slice(&digits);
        bytes.extend_from_slice(br#"":0,"#);
        increment(&mut digits);
    }
    bytes.pop();
    bytes.extend_from_slice(b"}}");
    bytes.resize(size, b' ');
    bytes
}

/// Add one to a decimal number held as ASCII digits, growing it on overflow.
fn increment(digits: &mut Vec<u8>) {
    for digit in digits.iter_mut().rev() {
        if *digit == b'9' {
            *digit = b'0';
        } else {
            *digit += 1;
            return;
        }
    }
    digits.insert(0, b'1');
}

fn json_allocations() {
    let depth = format!("{}0{}", "[".repeat(16_384), "]".repeat(16_384));
    for artifact in [ArtifactKind::Inventory, ArtifactKind::Index] {
        let nodes = many_files(17 * 1024 * 1024, artifact);
        let keys = many_keys(3 * 1024 * 1024, 32, artifact);
        measured(&nodes, artifact, Limit::JsonNodes, 64 * 1024);
        measured(&keys, artifact, Limit::JsonKeys, 12 * 1024 * 1024);
        measured(depth.as_bytes(), artifact, Limit::JsonDepth, 64 * 1024);
        for mut bytes in [nodes, keys] {
            bytes.resize(64 * 1024 * 1024 + 1, b' ');
            measured(&bytes, artifact, Limit::File, 1024);
        }
    }
    let bytes = many_keys(2 * 1024 * 1024, 32, ArtifactKind::Inventory);
    let region = Region::new(GLOBAL);
    let accepted = Inventory::parse(&bytes, Limits::default()).unwrap();
    let stats = region.change();
    assert!(stats.bytes_allocated < 16 * 1024 * 1024, "{stats:?}");
    let retained = stats
        .bytes_allocated
        .saturating_sub(stats.bytes_deallocated);
    assert!(retained < 32 * 1024, "{stats:?}");
    assert!(accepted.files.is_empty());
    println!(
        "Accepted ignored object: allocated {}, retained {retained}",
        stats.bytes_allocated
    );
}
