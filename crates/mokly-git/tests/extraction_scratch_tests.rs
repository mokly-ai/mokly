//! Converted files of an extraction stay in a private directory beside its destination.

#![cfg(unix)]

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

use mokly_git::control::Token;
use mokly_git::disk::SystemDisk;
use mokly_git::identity::ObjectId;
use mokly_git::repository::{GitRepositories, Repositories};
use mokly_git::tree::Limits;

mod support;
use support::Fixture;

/// Git runs the filter in the repository, so the command needs no absolute path.
#[test]
fn an_extraction_converts_in_a_private_directory_beside_its_destination() {
    let fixture = Fixture::new();
    fixture.write(".gitattributes", b"*.txt filter=spy\n");
    fixture.write("notes.txt", b"secret\n");
    let base = fixture.commit();
    let stage = fixture.root().join("stage");
    fs::create_dir(&stage).unwrap();
    let spy = "ls -ld stage/mokly-git-converted-* > seen && cat";
    fixture.git(&["config", "filter.spy.required", "true"]);
    fixture.git(&["config", "filter.spy.smudge", spy]);
    fixture
        .repository()
        .extract(&base, &stage.join("data"), Limits::default())
        .unwrap();
    let seen = fs::read_to_string(fixture.root().join("seen")).unwrap();
    assert_eq!(seen.lines().count(), 1, "{seen}");
    // `S` is a group flag that a parent directory can pass on. It gives no access.
    assert_eq!(seen[..10].replace('S', "-"), "drwx------", "{seen}");
    let left: Vec<_> = fs::read_dir(&stage)
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(left, ["data"]);
    assert_eq!(fs::read(stage.join("data/notes.txt")).unwrap(), b"secret\n");
}

#[test]
fn unusable_temporary_folder_probe() {
    let Some(root) = env::var_os("MOKLY_TEST_SCRATCH_ROOT").map(PathBuf::from) else {
        return;
    };
    let repositories: &dyn Repositories = &GitRepositories {
        runner: support::runner(Arc::new(Token::default())),
        disk: Arc::new(SystemDisk),
    };
    let repository = repositories.open(&root).unwrap();
    let base = ObjectId::parse(&env::var("MOKLY_TEST_SCRATCH_BASE").unwrap()).unwrap();
    let first = repository.source_key(&base).unwrap();
    assert_ne!(repository.source_key(&base).unwrap(), first);
    let target = root.join("target");
    repository
        .extract(&base, &target, Limits::default())
        .unwrap();
}

#[test]
fn filtered_base_sources_need_no_system_temporary_folder() {
    let fixture = Fixture::new();
    fixture.write(".gitattributes", b"*.txt filter=same\n");
    fixture.write("notes.txt", b"base\n");
    fixture.git(&["config", "filter.same.smudge", "cat"]);
    let base = fixture.commit();
    let output = Command::new(env::current_exe().unwrap())
        .args(["--exact", "unusable_temporary_folder_probe", "--nocapture"])
        .env("MOKLY_TEST_SCRATCH_ROOT", fixture.root())
        .env("MOKLY_TEST_SCRATCH_BASE", base.as_str())
        .env("TMPDIR", Path::new("/dev/null"))
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    let extracted = fixture.root().join("target/notes.txt");
    assert_eq!(fs::read(extracted).unwrap(), b"base\n");
}
