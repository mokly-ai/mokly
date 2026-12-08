//! A private output stage over mocked files, for tests that open a stage.

use std::path::Path;
use std::sync::Arc;

use mokly_static::filesystem::{self, FilesMock, Identity};
use mokly_static::location::Boundary;
use mokly_static::stage_writer::StageWriter;
use mokly_static::transaction::{Cancellation, OutputTransactions, Transactions};
use unimock::{MockFn, Unimock, matching};

/// Open the stage of `/repo/site`, whose reservation files exist only in a mock.
pub(crate) fn open_stage(
    cancellation: Arc<dyn Cancellation>,
) -> mokly_static::error::Result<StageWriter> {
    let root = if cfg!(windows) {
        Path::new("C:/repo")
    } else {
        Path::new("/repo")
    };
    let namespace = root.join(".mokly-export-reservations");
    let locks = namespace.join("locks");
    let owner = namespace.join(".owner");
    let marker = b"mokly-export-reservations-v1\n";
    let files = Unimock::new((
        FilesMock::project
            .each_call(matching!(_))
            .answers(&|_, path| Ok(path.into())),
        FilesMock::entry
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(if path == owner {
                    Some(filesystem::Entry::File(marker.len() as u64))
                } else if path == root || path == namespace || path == locks {
                    Some(filesystem::Entry::Directory(Identity {
                        native: (1, 1),
                        created: None,
                    }))
                } else {
                    None
                })
            })),
        FilesMock::read
            .some_call(matching!(_, _))
            .returns(Ok(marker.to_vec())),
        FilesMock::mkdir
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        FilesMock::write.some_call(matching!(_, _)).returns(Ok(())),
    ));
    OutputTransactions {
        files: Arc::new(files),
        rename: Arc::new(Unimock::new(())),
    }
    .open(
        &root.join("site"),
        Boundary {
            allowed: root.into(),
            lexical_allowed: None,
            roots: vec![],
            inputs: vec![],
        },
    )?
    .open_stage(cancellation)
}
