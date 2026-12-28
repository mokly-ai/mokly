//! The upload of an installed output holds its directory until its last owner ends.

use std::fs;
use std::sync::Arc;
use std::thread;

use mokly_cli::publication::build::Installed;
use tempfile::TempDir;
use tokio::sync::oneshot::error::TryRecvError;

use super::install;

#[test]
fn the_last_owner_of_the_upload_releases_the_installed_output() {
    let directory = TempDir::new().unwrap();
    let Installed {
        prepared,
        mut released,
    } = Installed::open(install(directory.path())).unwrap();
    let output = prepared.directory.clone();
    let read = Arc::clone(&prepared);
    drop(prepared);
    assert_eq!(released.try_recv(), Err(TryRecvError::Empty));
    let reader = thread::spawn(move || drop(read));
    assert!(released.blocking_recv().is_err());
    fs::remove_dir_all(&output).unwrap();
    reader.join().unwrap();
}
