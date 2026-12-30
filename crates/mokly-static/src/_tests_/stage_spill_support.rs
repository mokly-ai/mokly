//! Record the stage of a view pass whose stores spill into unnamed scratch files.

use std::path::Path;
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::filesystem::{FilesMock, SpillFile, SpillFileMock};
use crate::stage_support::{Writes, active, open, ordinary_writes, relative};
use crate::stage_writer::StageWriter;

/// One scratch file, whose bytes and reads `writes` records. A store can write without a
/// read, so the mock checks no call count.
fn recorded_scratch(writes: &Arc<Mutex<Writes>>) -> Unimock {
    let index = {
        let mut writes = writes.lock().unwrap();
        writes.scratch.push(Vec::new());
        writes.scratch.len() - 1
    };
    let written = writes.clone();
    let read = writes.clone();
    Unimock::new((
        SpillFileMock::write
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, offset, bytes| {
                let file = &mut written.lock().unwrap().scratch[index];
                let end = file.len() as u64;
                assert_eq!(offset, end, "each record follows the last one");
                file.extend_from_slice(bytes);
                Ok(())
            })),
        SpillFileMock::read
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, offset, size| {
                let mut writes = read.lock().unwrap();
                writes.reads.push(format!("{index}@{offset}"));
                let start = usize::try_from(offset).unwrap();
                Ok(writes.scratch[index][start..start + size].to_vec())
            })),
    ))
    .no_verify_in_drop()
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

/// The calls that a spill writer answers beyond its writes.
enum Spill {
    Read,
    Discard,
    Pass,
}

fn spill_writer(limit: usize, spill: Spill) -> (StageWriter, Arc<Mutex<Writes>>) {
    let writes = Arc::new(Mutex::new(Writes::default()));
    let spills = writes.clone();
    let removed = writes.clone();
    let children = writes.clone();
    let directories = writes.clone();
    let read = FilesMock::spill_file
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, directory| {
            assert_eq!(relative(directory), "", "the scratch stays in the stage");
            Ok(Arc::new(recorded_scratch(&spills)) as Arc<dyn SpillFile>)
        }));
    let discard = (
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
                Ok(())
            })),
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
        Spill::Read => Unimock::new((ordinary_writes(writes.clone()), read)),
        Spill::Discard => Unimock::new((ordinary_writes(writes.clone()), read, discard)),
        Spill::Pass => {
            Unimock::new((ordinary_writes(writes.clone()), read, discard)).no_verify_in_drop()
        }
    };
    let writer = open("/repo/site", active(), files, writes.clone(), limit);
    (writer, writes)
}
