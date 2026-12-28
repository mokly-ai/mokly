//! The state of a real file changes with its content, its replacement, and the target of its link.

use std::fs::{self, File, FileTimes};
use std::path::Path;
use std::time::{Duration, SystemTime};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_source_interface::read_states::{FileState, FileStates};
use tempfile::TempDir;

fn state(path: &Path) -> Option<FileState> {
    WorkingTree.state(path).unwrap()
}

/// Write a file with one fixed modification time, as an installer does.
fn installed(path: &Path, text: &str) {
    fs::write(path, text).unwrap();
    let time = SystemTime::UNIX_EPOCH + Duration::new(1_000_000_000, 123_456_700);
    let file = File::options().write(true).open(path).unwrap();
    file.set_times(FileTimes::new().set_modified(time)).unwrap();
}

#[test]
fn a_replacement_with_the_same_length_and_time_has_another_state() {
    let directory = TempDir::new().unwrap();
    let file = directory.path().join("file");
    let next = directory.path().join("next");
    installed(&file, "before");
    installed(&next, "after!");
    let before = state(&file).unwrap();
    assert_eq!(state(&file), Some(before.clone()));
    fs::rename(&next, &file).unwrap();
    assert_ne!(state(&file), Some(before));
}

#[test]
fn a_write_in_place_gives_another_state() {
    let directory = TempDir::new().unwrap();
    let file = directory.path().join("file");
    installed(&file, "before");
    let before = state(&file);
    fs::write(&file, "after!").unwrap();
    assert_ne!(state(&file), before);
}

#[test]
fn only_a_regular_file_has_a_state() {
    let directory = TempDir::new().unwrap();
    let file = directory.path().join("file");
    fs::write(&file, "").unwrap();
    assert!(state(&file).is_some());
    assert_eq!(state(directory.path()), None);
    assert_eq!(state(&directory.path().join("absent")), None);
    assert_eq!(state(&file.join("below")), None);
}

#[cfg(unix)]
#[test]
fn a_link_has_the_state_of_its_file() {
    let directory = TempDir::new().unwrap();
    let [first, second, link] = ["first", "second", "link"].map(|name| directory.path().join(name));
    installed(&first, "one");
    installed(&second, "two");
    std::os::unix::fs::symlink(&first, &link).unwrap();
    assert_eq!(state(&link), state(&first));
    fs::remove_file(&link).unwrap();
    std::os::unix::fs::symlink(&second, &link).unwrap();
    assert_eq!(state(&link), state(&second));
    assert_ne!(state(&second), state(&first));
}
