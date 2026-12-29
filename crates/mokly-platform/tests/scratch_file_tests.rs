//! Scratch files on the real file system of a directory.

use std::fs;
use std::io::ErrorKind;

use mokly_platform::scratch_file::ScratchFile;

#[test]
fn records_read_back_in_any_order_and_the_directory_stays_empty() {
    let directory = tempfile::tempdir().unwrap();
    let entries = || fs::read_dir(directory.path()).unwrap().count();
    {
        let file = ScratchFile::create_in(directory.path()).unwrap();
        file.write_all_at(b"first", 0).unwrap();
        file.write_all_at(b"second", 5).unwrap();
        file.write_all_at(b"third", 11).unwrap();
        let read = |offset, size| {
            let mut bytes = vec![0; size];
            file.read_exact_at(&mut bytes, offset).unwrap();
            bytes
        };
        assert_eq!(read(11, 5), b"third");
        assert_eq!(read(0, 5), b"first");
        file.write_all_at(b"fourth", 16).unwrap();
        assert_eq!(read(5, 6), b"second");
        assert_eq!(read(16, 6), b"fourth");
        let past = file.read_exact_at(&mut [0; 7], 16).unwrap_err();
        assert_eq!(past.kind(), ErrorKind::UnexpectedEof);
        #[cfg(unix)]
        assert_eq!(entries(), 0, "the open file has no name");
    }
    assert_eq!(entries(), 0, "the dropped file left no name");
}

#[test]
fn a_missing_directory_gets_no_file() {
    let directory = tempfile::tempdir().unwrap();
    let missing = directory.path().join("missing");
    let error = ScratchFile::create_in(&missing).unwrap_err();
    assert_eq!(error.kind(), ErrorKind::NotFound);
    assert!(!missing.exists());
}
