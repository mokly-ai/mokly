//! Record the stage of a view pass whose stores spill into unnamed scratch files.

use std::path::Path;
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::error::Result;
use crate::filesystem::{FilesMock, SpillFile};
use crate::stage_support::{Writes, active, open, ordinary_writes, relative};
use crate::stage_writer::StageWriter;

struct RecordedScratch {
    index: usize,
    writes: Arc<Mutex<Writes>>,
}

impl SpillFile for RecordedScratch {
    fn write(&self, offset: u64, bytes: &[u8]) -> Result<()> {
        let mut writes = self.writes.lock().unwrap();
        let file = &mut writes.scratch[self.index];
        assert_eq!(
            offset,
            file.len() as u64,
            "each record follows the last one"
        );
        file.extend_from_slice(bytes);
        Ok(())
    }

    fn read(&self, offset: u64, size: usize) -> Result<Vec<u8>> {
        let mut writes = self.writes.lock().unwrap();
        writes.reads.push(format!("{}@{offset}", self.index));
        let start = usize::try_from(offset).unwrap();
        Ok(writes.scratch[self.index][start..start + size].to_vec())
    }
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
            let mut writes = spills.lock().unwrap();
            writes.scratch.push(Vec::new());
            Ok(Arc::new(RecordedScratch {
                index: writes.scratch.len() - 1,
                writes: spills.clone(),
            }) as Arc<dyn SpillFile>)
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
                writes.removed.push(name);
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
