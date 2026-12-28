//! The directory of converted files never takes more than its space.

use std::fs;

use crate::checkout_files::{BatchFiles, DirectoryFiles, Scratch};

#[test]
fn a_directory_stores_no_byte_past_its_space_and_clear_frees_it() {
    let directory = tempfile::tempdir().unwrap();
    let stored = || {
        let files = fs::read_dir(directory.path()).unwrap();
        files
            .map(|file| fs::read(file.unwrap().path()).unwrap().len())
            .sum::<usize>()
    };
    let scratch = Scratch {
        directory: directory.path(),
        space: 5,
    };
    let mut files = DirectoryFiles::new(scratch, 2);
    for (index, complete, total) in [(0, true, 4), (1, false, 5)] {
        files.open(index).unwrap();
        files.write(index, b"four").unwrap();
        assert_eq!(files.complete(), complete);
        assert_eq!(stored(), total);
    }
    files.clear().unwrap();
    assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 0);
    files.open(1).unwrap();
    files.write(1, b"fives").unwrap();
    assert!(files.complete());
    assert_eq!(stored(), 5);
}
