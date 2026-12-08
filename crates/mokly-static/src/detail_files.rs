//! Encode entry details on the render workers and write them in path order.

use std::collections::BTreeMap;
use std::mem;
use std::sync::{Mutex, MutexGuard};

use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::ComparisonTask;
use mokly_model::namespace::viewer;
use mokly_model::public_detail::EntryDetailV4;

use crate::error::{Error, InternalError, Result};
use crate::identity;
use crate::stage_writer::StageWriter;
use crate::transaction::Cancellation;

/// The output path of the entry detail file of one catalogue path.
pub(crate) fn file_path(path: &str) -> String {
    viewer(&format!("entries/{path}.json"))
}

/// Stamp the identity of every detail and write its file. The generation's ordered
/// stream encodes a window of details on its workers while this thread writes them
/// in path order.
pub(crate) fn write(
    generation: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetailV4>,
    writer: &mut StageWriter,
) -> Result<()> {
    let cancellation = writer.cancellation();
    let encodings = Encodings {
        slots: details
            .iter_mut()
            .map(|(path, detail)| Slot {
                path,
                state: Mutex::new(State::Waiting(detail)),
            })
            .collect(),
        cancellation: cancellation.as_ref(),
    };
    let mut writes = Writes {
        encodings: &encodings,
        writer,
        written: 0,
        outcome: Ok(()),
    };
    generation.schedule_comparison_stream(&encodings, &mut writes);
    writes.outcome?;
    if writes.written != encodings.slots.len() {
        return Err(InternalError::IncompleteDetails.into());
    }
    Ok(())
}

/// Worker side: each task stamps and encodes one detail and owns only its slot.
/// A task that has not started skips after the command is cancelled.
struct Encodings<'a> {
    slots: Vec<Slot<'a>>,
    cancellation: &'a dyn Cancellation,
}

impl ComparisonTask for Encodings<'_> {
    fn run(&self, index: usize) {
        let Some(slot) = self.slots.get(index) else {
            return;
        };
        let mut state = slot.lock();
        let State::Waiting(detail) = mem::replace(&mut *state, State::Taken) else {
            return;
        };
        if self.cancellation.requested() {
            *state = State::Cancelled;
            return;
        }
        detail.detail_id = identity::detail_id(detail);
        let bytes = tracing::info_span!("detail.build").in_scope(|| identity::json(detail));
        *state = State::Encoded(bytes);
    }
}

/// One detail in path order, before and after its encoding.
struct Slot<'a> {
    path: &'a str,
    state: Mutex<State<'a>>,
}

impl<'a> Slot<'a> {
    fn lock(&self) -> MutexGuard<'_, State<'a>> {
        self.state.lock().unwrap_or_else(|error| error.into_inner())
    }
}

enum State<'a> {
    /// The detail before its task stamps its identity.
    Waiting(&'a mut EntryDetailV4),
    /// The exact file bytes of the stamped detail, until this thread writes them.
    Encoded(Vec<u8>),
    /// The command was cancelled before this detail's task started.
    Cancelled,
    /// The task took the detail, or this thread took the bytes.
    Taken,
}

/// Calling-thread side: write each encoded detail in path order. A failed write
/// stops the stream, so no later detail is written.
struct Writes<'e, 'a, 'w> {
    encodings: &'e Encodings<'a>,
    writer: &'w mut StageWriter,
    written: usize,
    outcome: Result<()>,
}

impl ComparisonConsumer for Writes<'_, '_, '_> {
    fn admit(&mut self, index: usize) -> bool {
        index < self.encodings.slots.len()
    }

    fn consume(&mut self, index: usize) -> bool {
        self.outcome = self.file(index);
        if self.outcome.is_err() {
            return false;
        }
        self.written += 1;
        true
    }
}

impl Writes<'_, '_, '_> {
    fn file(&mut self, index: usize) -> Result<()> {
        let slot = self
            .encodings
            .slots
            .get(index)
            .ok_or(InternalError::IncompleteDetails)?;
        let bytes = match mem::replace(&mut *slot.lock(), State::Taken) {
            State::Encoded(bytes) => bytes,
            State::Cancelled => return Err(Error::Cancelled),
            State::Waiting(_) | State::Taken => return Err(InternalError::IncompleteDetails.into()),
        };
        self.writer.write(&file_path(slot.path), &bytes)
    }
}
