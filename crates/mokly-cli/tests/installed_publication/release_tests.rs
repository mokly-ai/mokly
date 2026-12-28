//! The installed output stays open for its last reader only.

use std::fs;
use std::sync::Arc;
use std::thread;

use mokly_cli::publication::source::InstalledBlobs;
use mokly_publish::snapshot::{BlobSource, Prepared};
use tempfile::TempDir;
use tokio::sync::oneshot::error::TryRecvError;

use super::install;

#[test]
fn the_last_owner_of_the_installed_output_releases_its_directory() {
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
