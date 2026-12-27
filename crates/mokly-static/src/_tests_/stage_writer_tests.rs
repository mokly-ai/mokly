//! Output admission, cancellation, and marker serialization through the stage writer.

use std::io::{Cursor, empty};
use std::path::Path;

use mokly_model::output::ownership::Ownership;
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Publication};
use mokly_model::output::upload_fields::{Branch, ConfigPath};
use mokly_model::output::validation::{FILE_LIMIT, MANIFEST, MARKER};
use mokly_model::routes;
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_source_interface::stream::OpenedSource;
use unimock::{MockFn, Unimock, matching};

use crate::error::Error;
use crate::stage_support::{active, writer, writer_with_stream};
use crate::transaction::CancellationMock;

#[test]
fn rejects_unsafe_names_and_each_collision_direction() {
    let (mut stage, writes) = writer(active());
    for path in ["", "../a", "/a", "a//b", "a:b", "a\\b", "a\u{85}b"] {
        assert!(
            matches!(stage.write(path, b""), Err(Error::Portable { path: rejected }) if rejected == path)
        );
    }
    assert!(writes.lock().unwrap().files.is_empty());

    for (first, second, other) in [
        ("a", "A", "a"),
        ("a", "a/b", "a"),
        ("A/b", "a", "A/b"),
        ("ordinary", MARKER, MARKER),
        ("ordinary", ".MOKLY-export-artifact/child", MARKER),
    ] {
        let (mut stage, writes) = writer(active());
        stage.write(first, b"x").unwrap();
        assert!(
            matches!(stage.write(second, b"x"), Err(Error::Collision { path, other: existing }) if path == second && existing == other)
        );
        assert_eq!(writes.lock().unwrap().files.len(), 1);
    }

    let pending = routes::comparison_generation(".pending");
    let pending_root = pending.trim_end_matches('/');
    for path in [
        pending_root.to_owned(),
        format!("{pending}view.html").to_uppercase(),
    ] {
        assert!(
            matches!(stage.write(&path, b"x"), Err(Error::Collision { path: rejected, other }) if rejected == path && other == pending_root)
        );
    }
    for path in ["ß.html", "ss.html", "a\u{200d}b", "a+b.js", "覆盖.pdf"] {
        stage.write(path, b"x").unwrap();
    }
    assert_eq!(stage.entries().len(), 5);
}

#[test]
fn rejects_above_64_mib_and_admits_the_exact_limit_without_reserving_the_failed_path() {
    let bytes = vec![0; 67_108_865];
    let (mut stage, writes) = writer(active());
    assert!(
        matches!(stage.write("ordinary.bin", &bytes), Err(Error::TooLarge { path }) if path == "ordinary.bin")
    );
    assert!(writes.lock().unwrap().files.is_empty());
    stage.write("ordinary.bin", &bytes[..67_108_864]).unwrap();
    assert_eq!(stage.entries().len(), 1);
    assert_eq!(stage.entries()[0].path, "ordinary.bin");
    assert_eq!(stage.entries()[0].size, 67_108_864);
}

#[test]
fn rejects_an_oversized_stream_before_creating_or_reserving_the_file() {
    let (mut stage, writes) = writer_with_stream(active());
    let path = "static/large.bin";
    let input = Path::new("/repo/large.bin");
    let empty_digest = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    let mut stream = OpenedSource {
        reader: Box::new(empty()),
        length: FILE_LIMIT as u64 + 1,
    };
    let result = stage.write_stream(path, input, empty_digest, &mut stream);
    assert!(
        matches!(&result, Err(Error::TooLarge { path: rejected }) if rejected == path),
        "{result:?}"
    );
    assert!(writes.lock().unwrap().streamed.is_empty());
    assert!(stage.entries().is_empty());

    stream.length = 0;
    stage
        .write_stream(path, input, empty_digest, &mut stream)
        .unwrap();
    stage.finish(None).unwrap();
}

#[test]
fn plain_build_uses_the_same_sorted_writer_without_upload_metadata() {
    let (mut stage, writes) = writer(active());
    for path in ["index.html", "404.html"] {
        stage.write(path, b"shell").unwrap();
    }
    let artifact = stage.finish(None).unwrap();
    let writes = writes.lock().unwrap();
    let paths: Vec<_> = writes.files.iter().map(|file| file.path.as_str()).collect();
    assert_eq!(paths, ["index.html", "404.html", MARKER]);
    let ownership = Ownership::parse(&writes.files[2].bytes).unwrap();
    assert_eq!(ownership.schema_version, EXPORT_OWNERSHIP);
    assert_eq!(ownership.files, artifact.ownership.files);
    assert_eq!(
        ownership
            .files
            .iter()
            .map(|entry| entry.path.as_str())
            .collect::<Vec<_>>(),
        ["404.html", "index.html"]
    );
    for entry in ownership.files {
        assert_eq!(
            entry.sha256,
            mokly_model::output::validation::digest(b"shell")
        );
        assert_eq!(entry.size, 5);
    }
}

#[test]
fn marker_writer_has_no_publication_file_count_ceiling() {
    let (mut stage, writes) = writer(active());
    for index in 0..60_000 {
        stage.write(&format!("file-{index:05}"), b"").unwrap();
    }
    let artifact = stage.finish(None).unwrap();
    let writes = writes.lock().unwrap();
    assert_eq!(writes.files.len(), 60_001);
    let marker = writes.files.last().unwrap();
    assert_eq!(marker.path, MARKER);
    let ownership = Ownership::parse(&marker.bytes).unwrap();
    assert_eq!(ownership.files.len(), 60_000);
    assert_eq!(ownership.files, artifact.ownership.files);
}

#[test]
fn writes_manifest_before_marker_and_sorts_entries_in_utf16_order() {
    let (mut stage, writes) = writer(active());
    for path in ["\u{e000}.html", "\u{10000}.html"] {
        stage.write(path, b"body").unwrap();
    }
    let metadata = Publication {
        mokly_version: "0.14.0".into(),
        repository: Repository::parse("example.com/team/project").unwrap(),
        branch: Branch::new("main").unwrap(),
        head_sha: "a".repeat(40),
        pull_request: None,
    }
    .metadata(&BuildInventory {
        config_path: ConfigPath::new(Path::new("/repo/mokly.config.json"), Path::new("/repo"))
            .unwrap(),
        exported_at: "2026-11-30T12:00:00.000Z".into(),
        comparison: None,
    })
    .unwrap();
    let expected = metadata.bytes().unwrap();
    let artifact = stage.finish(Some(metadata)).unwrap();
    let writes = writes.lock().unwrap();
    assert_eq!(
        writes
            .files
            .iter()
            .map(|file| file.path.as_str())
            .collect::<Vec<_>>(),
        ["\u{e000}.html", "\u{10000}.html", MANIFEST, MARKER]
    );
    assert_eq!(writes.files[2].bytes, expected);
    let ownership = Ownership::parse(&writes.files[3].bytes).unwrap();
    assert_eq!(ownership.files, artifact.ownership.files);
    assert_eq!(
        ownership
            .files
            .iter()
            .map(|entry| entry.path.as_str())
            .collect::<Vec<_>>(),
        [MANIFEST, "\u{10000}.html", "\u{e000}.html"]
    );
}

#[test]
fn cancellation_stops_the_next_file_including_the_marker() {
    for marker in [false, true] {
        let cancellation = Unimock::new((
            CancellationMock::requested
                .next_call(matching!())
                .returns(false),
            CancellationMock::requested
                .next_call(matching!())
                .returns(true),
        ));
        let (mut stage, writes) = writer(cancellation);
        stage.write("index.html", b"head").unwrap();
        let result = if marker {
            stage.finish(None).map(|_| ())
        } else {
            stage.write("404.html", b"head")
        };
        assert!(matches!(result, Err(Error::Cancelled)));
        assert_eq!(
            writes
                .lock()
                .unwrap()
                .files
                .iter()
                .map(|file| file.path.as_str())
                .collect::<Vec<_>>(),
            ["index.html"]
        );
    }
}

#[test]
fn failed_stream_write_prevents_finishing_the_stage() {
    let (mut stage, writes) = writer_with_stream(active());
    stage.write("index.html", b"shell").unwrap();
    let input = Path::new("/repo/image.svg");
    let mut stream = OpenedSource {
        reader: Box::new(Cursor::new(b"edited")),
        length: 6,
    };
    let result = stage.write_stream(
        "static/image.svg",
        input,
        "cc29f15bbf1ba394b77d24082ab5df9c29faf1418b8067f8764aef4ad0ae0974",
        &mut stream,
    );
    assert!(matches!(result, Err(Error::InputsChanged { path }) if path == input));
    assert_eq!(stage.entries().len(), 1);
    assert_eq!(stage.entries()[0].path, "index.html");
    assert!(
        matches!(stage.finish(None), Err(Error::Unexpected { path }) if path == Path::new("/reservation/stage"))
    );
    let writes = writes.lock().unwrap();
    assert_eq!(writes.sorted()["static/image.svg"], b"edited");
    assert!(!writes.sorted().contains_key(MARKER));
}
