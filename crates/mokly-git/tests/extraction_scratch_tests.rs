//! Converted files of an extraction stay in a private directory beside its destination.

#![cfg(unix)]

use std::fs;

use mokly_git::tree::Limits;

mod support;
use support::Fixture;

#[test]
fn an_extraction_converts_in_a_private_directory_beside_its_destination() {
    let fixture = Fixture::new();
    fixture.write(".gitattributes", b"*.txt filter=spy\n");
    fixture.write("notes.txt", b"secret\n");
    let base = fixture.commit();
    let cache = tempfile::tempdir().unwrap();
    let stage = cache.path().join("stage");
    fs::create_dir(&stage).unwrap();
    let seen = cache.path().join("seen");
    fixture.git(&["config", "filter.spy.required", "true"]);
    fixture.git(&[
        "config",
        "filter.spy.smudge",
        &format!(
            "ls -ld '{}'/mokly-git-converted-* > '{}' && cat",
            stage.display(),
            seen.display()
        ),
    ]);
    fixture
        .repository()
        .extract(&base, &stage.join("data"), Limits::default())
        .unwrap();
    let seen = fs::read_to_string(seen).unwrap();
    assert!(seen.starts_with("drwx------"), "{seen}");
    assert_eq!(seen.lines().count(), 1, "{seen}");
    let left: Vec<_> = fs::read_dir(&stage)
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(left, ["data"]);
    assert_eq!(fs::read(stage.join("data/notes.txt")).unwrap(), b"secret\n");
}
