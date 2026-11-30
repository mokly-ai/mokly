//! Record the stage's writes and exclusive moves without host filesystem access.

use std::collections::BTreeMap;
use std::io::{self, Write};
use std::mem;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_model::output::artifact::File;
use mokly_platform::rename::Rename;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::filesystem::{Entry, FilesMock, Identity};
use crate::stage_writer::StageWriter;
use crate::transaction::{Cancellation, CancellationMock};

pub(crate) fn active() -> Unimock {
    Unimock::new(
        CancellationMock::requested
            .each_call(matching!())
            .returns(false),
    )
}

#[derive(Default)]
pub(crate) struct Writes {
    pub(crate) files: Vec<File>,
    pub(crate) streamed: Vec<String>,
    pub(crate) moves: Vec<(String, String)>,
}

impl Writes {
    pub(crate) fn sorted(&self) -> BTreeMap<&str, &[u8]> {
        self.files
            .iter()
            .map(|file| (file.path.as_str(), file.bytes.as_ref()))
            .collect()
    }
}

struct StreamFile {
    path: String,
    bytes: Vec<u8>,
    writes: Arc<Mutex<Writes>>,
}

impl Write for StreamFile {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.bytes.write(bytes)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl Drop for StreamFile {
    fn drop(&mut self) {
        self.writes.lock().unwrap().files.push(File {
            path: mem::take(&mut self.path),
            bytes: mem::take(&mut self.bytes).into(),
        });
    }
}

struct Move(Arc<Mutex<Writes>>);

impl Rename for Move {
    fn exclusive(&self, source: &Path, destination: &Path) -> mokly_platform::error::Result<()> {
        let mut writes = self.0.lock().unwrap();
        let from = relative(source);
        let to = relative(destination);
        for file in &mut writes.files {
            let path = Path::new(&file.path);
            if let Ok(suffix) = path.strip_prefix(&from) {
                file.path = format!("{to}/{}", suffix.display()).replace('\\', "/");
            }
        }
        writes.moves.push((from, to));
        Ok(())
    }
}

pub(crate) fn writer(
    cancellation: impl Cancellation + 'static,
) -> (StageWriter, Arc<Mutex<Writes>>) {
    writer_at("/repo/site", cancellation)
}

pub(crate) fn writer_without_files(cancellation: impl Cancellation + 'static) -> StageWriter {
    open(
        "/repo/site",
        cancellation,
        Unimock::new(FilesMock::mkdir.some_call(matching!(_)).returns(Ok(()))),
        Arc::new(Mutex::new(Writes::default())),
    )
}

pub(crate) fn writer_at(
    directory: &str,
    cancellation: impl Cancellation + 'static,
) -> (StageWriter, Arc<Mutex<Writes>>) {
    let writes = Arc::new(Mutex::new(Writes::default()));
    let files = Unimock::new(ordinary_writes(writes.clone()));
    let writer = open(directory, cancellation, files, writes.clone());
    (writer, writes)
}

pub(crate) fn writer_with_stream(
    cancellation: impl Cancellation + 'static,
) -> (StageWriter, Arc<Mutex<Writes>>) {
    let writes = Arc::new(Mutex::new(Writes::default()));
    let recorded = writes.clone();
    let files = Unimock::new((
        ordinary_writes(writes.clone()),
        FilesMock::create_file
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let path = relative(path);
                recorded.lock().unwrap().streamed.push(path.clone());
                Ok(Box::new(StreamFile {
                    path,
                    bytes: Vec::new(),
                    writes: recorded.clone(),
                }) as Box<dyn Write>)
            }))
            .n_times(1),
    ));
    let writer = open("/repo/site", cancellation, files, writes.clone());
    (writer, writes)
}

fn ordinary_writes(recorded: Arc<Mutex<Writes>>) -> impl Clause {
    (
        FilesMock::entry.each_call(matching!(_)).answers(&|_, _| {
            Ok(Some(Entry::Directory(Identity {
                native: (1, 1),
                created: None,
            })))
        }),
        FilesMock::mkdir
            .some_call(matching!(_))
            .answers(&|_, _| Ok(())),
        FilesMock::write
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, path, bytes| {
                recorded.lock().unwrap().files.push(File {
                    path: relative(path),
                    bytes: bytes.to_vec().into(),
                });
                Ok(())
            })),
    )
}

fn open(
    directory: &str,
    cancellation: impl Cancellation + 'static,
    files: Unimock,
    writes: Arc<Mutex<Writes>>,
) -> StageWriter {
    StageWriter::open(
        directory.into(),
        "/reservation/stage".into(),
        Arc::new(files),
        Arc::new(Move(writes)),
        Arc::new(cancellation),
        Default::default(),
    )
    .unwrap()
}

fn relative(path: &Path) -> String {
    path.strip_prefix("/reservation/stage")
        .unwrap()
        .to_string_lossy()
        .replace('\\', "/")
}
