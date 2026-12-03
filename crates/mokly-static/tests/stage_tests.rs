//! An unfinished stage stays private and cleanup removes it as one unit.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_model::routes;
use mokly_platform::rename::SystemRename;
use mokly_static::error::Error;
use mokly_static::filesystem::SystemFiles;
use mokly_static::location::Boundary;
use mokly_static::transaction::{Cancellation, OutputTransactions, Transaction, Transactions};

struct Active;

impl Cancellation for Active {
    fn requested(&self) -> bool {
        false
    }
}

fn open(root: &Path) -> Box<dyn Transaction> {
    let transaction = OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    }
    .open(
        &root.join("site"),
        Boundary {
            allowed: root.into(),
            lexical_allowed: None,
            roots: vec![],
            inputs: vec![],
        },
    )
    .unwrap();
    let mut writer = transaction.open_stage(Arc::new(Active)).unwrap();
    writer.write("index.html", b"head").unwrap();
    let stage = transaction.recovery_path().join("stage");
    let pending = stage.join(routes::comparison_generation(".pending"));
    fs::create_dir_all(&pending).unwrap();
    fs::write(pending.join("preview.html"), b"pending").unwrap();
    transaction
}

#[test]
fn an_incomplete_stage_cannot_be_installed() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let transaction = open(&root);
    assert!(
        matches!(transaction.install(&Active), Err(Error::Unexpected { path }) if path == transaction.recovery_path().join("stage"))
    );
    assert!(!transaction.output().exists());
    assert!(!transaction.recovery_path().exists());
}

#[test]
fn abandon_removes_the_partial_stage_and_pending_comparison() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let transaction = open(&root);
    transaction.abandon().unwrap();
    assert!(!transaction.output().exists());
    assert!(!transaction.recovery_path().exists());
}
