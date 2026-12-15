//! Record the stage's writes and exclusive moves without host filesystem access.

use std::collections::{BTreeMap, BTreeSet};
use std::io::{self, Write};
use std::mem;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_model::output::artifact::File;
use mokly_platform::rename::Rename;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::error::Error;
use crate::filesystem::{Entry, FilesMock, Identity};
use crate::stage_writer::StageWriter;
use crate::transaction::{BEFORE_DOCUMENT_MEMORY_LIMIT, Cancellation, CancellationMock};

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
    pub(crate) directories: BTreeSet<String>,
    pub(crate) reads: Vec<String>,
    pub(crate) removed: Vec<String>,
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
        BEFORE_DOCUMENT_MEMORY_LIMIT,
    )
}

pub(crate) fn writer_at(
    directory: &str,
    cancellation: impl Cancellation + 'static,
) -> (StageWriter, Arc<Mutex<Writes>>) {
    let writes = Arc::new(Mutex::new(Writes::default()));
    let files = Unimock::new(ordinary_writes(writes.clone()));
    let writer = open(
        directory,
        cancellation,
        files,
        writes.clone(),
        BEFORE_DOCUMENT_MEMORY_LIMIT,
    );
    (writer, writes)
}

pub(crate) fn writer_with_spill_limit(limit: usize) -> (StageWriter, Arc<Mutex<Writes>>) {
    spill_writer(limit, Spill::Read)
}

pub(crate) fn writer_for_discard() -> (StageWriter, Arc<Mutex<Writes>>) {
    spill_writer(0, Spill::Discard)
}

/// Spill every deferred document, record each read, and allow a discard. A view pass
/// can leave some of these calls unused, so the mock checks no call count.
pub(crate) fn writer_for_pass() -> (StageWriter, Arc<Mutex<Writes>>) {
    spill_writer(0, Spill::Pass)
}

/// The calls that a spill writer answers beyond its writes and its scratch removal.
enum Spill {
    Read,
    Discard,
    Pass,
}

fn spill_writer(limit: usize, spill: Spill) -> (StageWriter, Arc<Mutex<Writes>>) {
    let writes = Arc::new(Mutex::new(Writes::default()));
    let reads = writes.clone();
    let removed = writes.clone();
    let children = writes.clone();
    let directories = writes.clone();
    let spills = (
        ordinary_writes(writes.clone()),
        FilesMock::remove_stage
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let mut writes = removed.lock().unwrap();
                let name = relative(path);
                writes
                    .directories
                    .retain(|entry| !Path::new(entry).starts_with(&name));
                writes
                    .files
                    .retain(|file| !Path::new(&file.path).starts_with(&name));
                writes.removed.push(name);
                Ok(())
            })),
    );
    let read = FilesMock::read
        .each_call(matching!(_, _))
        .answers_arc(Arc::new(move |_, path, limit| {
            let mut writes = reads.lock().unwrap();
            let name = relative(path);
            let bytes = writes
                .files
                .iter()
                .find(|file| file.path == name && file.bytes.len() <= limit)
                .ok_or_else(|| Error::Unexpected { path: path.into() })?
                .bytes
                .to_vec();
            writes.reads.push(name);
            Ok(bytes)
        }));
    let discard = (
        FilesMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let name = relative(path);
                let writes = children.lock().unwrap();
                Ok(writes
                    .directories
                    .iter()
                    .map(String::as_str)
                    .chain(writes.files.iter().map(|file| file.path.as_str()))
                    .filter(|entry| Path::new(entry).parent() == Some(Path::new(&name)))
                    .map(|entry| Path::new("/reservation/stage").join(entry))
                    .collect())
            })),
        FilesMock::rmdir
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                directories
                    .lock()
                    .unwrap()
                    .directories
                    .remove(&relative(path));
                Ok(())
            })),
    );
    let files = match spill {
        Spill::Read => Unimock::new((spills, read)),
        Spill::Discard => Unimock::new((spills, discard)),
        Spill::Pass => Unimock::new((spills, read, discard)).no_verify_in_drop(),
    };
    let writer = open("/repo/site", active(), files, writes.clone(), limit);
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
    let writer = open(
        "/repo/site",
        cancellation,
        files,
        writes.clone(),
        BEFORE_DOCUMENT_MEMORY_LIMIT,
    );
    (writer, writes)
}

fn ordinary_writes(recorded: Arc<Mutex<Writes>>) -> impl Clause {
    let directories = recorded.clone();
    (
        FilesMock::entry.each_call(matching!(_)).answers(&|_, _| {
            Ok(Some(Entry::Directory(Identity {
                native: (1, 1),
                created: None,
            })))
        }),
        FilesMock::mkdir
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                directories
                    .lock()
                    .unwrap()
                    .directories
                    .insert(relative(path));
                Ok(())
            })),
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
    before_document_memory_limit: usize,
) -> StageWriter {
    StageWriter::open(
        directory.into(),
        "/reservation/stage".into(),
        Arc::new(files),
        Arc::new(Move(writes)),
        Arc::new(cancellation),
        Default::default(),
        before_document_memory_limit,
    )
    .unwrap()
}

fn relative(path: &Path) -> String {
    path.strip_prefix("/reservation/stage")
        .unwrap()
        .to_string_lossy()
        .replace('\\', "/")
}
