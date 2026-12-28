//! The upload and each of its reads hold the installed output until they end.

use std::fs;
use std::sync::Arc;
use std::thread;

use mokly_cli::publication::build::Installed;
use mokly_cli::publication::source::InstalledBlobs;
use mokly_publish::snapshot::{BlobSource, Prepared};
use tempfile::TempDir;
use tokio::sync::oneshot::error::TryRecvError;

use super::install;

#[test]
fn a_read_that_outlives_the_upload_holds_the_installed_output() {
    let directory = TempDir::new().unwrap();
    let artifact = install(directory.path());
    let (source, mut released) = InstalledBlobs::open(&artifact.directory).unwrap();
    let source: Arc<dyn BlobSource> = Arc::new(source);
    let read = Arc::clone(&source);
    let prepared = Prepared::new(artifact, source).unwrap();
    let output = prepared.directory.clone();
    drop(prepared);
    assert_eq!(released.try_recv(), Err(TryRecvError::Empty));
    let reader = thread::spawn(move || drop(read));
    assert!(released.blocking_recv().is_err());
    fs::remove_dir_all(&output).unwrap();
    reader.join().unwrap();
}

#[test]
fn the_release_of_a_prepared_upload_watches_its_own_directory() {
    let directory = TempDir::new().unwrap();
    let Installed {
        prepared,
        mut released,
    } = Installed::open(install(directory.path())).unwrap();
    assert_eq!(released.try_recv(), Err(TryRecvError::Empty));
    drop(prepared);
    assert_eq!(released.try_recv(), Err(TryRecvError::Closed));
}
