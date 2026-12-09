//! Encode current detail families on the render workers and write them in path order.

use std::cell::Cell;
use std::collections::BTreeMap;
use std::mem;
use std::sync::{Mutex, MutexGuard};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::ComparisonTask;
use mokly_model::detail_encoding::{self, EncodeError, EncodedDetail, FamilyOutput};
use mokly_model::namespace::viewer;
use mokly_model::projection;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;

use crate::error::{Error, InternalError, Result};
use crate::identity;
use crate::stage_writer::StageWriter;
use crate::transaction::Cancellation;

/// The output path of one current family detail file.
pub(crate) fn file_path(path: &str) -> String {
    viewer(&format!("entries/{path}.json"))
}

/// Encode each family file with its content id and write it. The generation's ordered
/// stream encodes a window of families on its workers while this thread writes them in
/// path order. Return the content id of each family by its parent path.
pub(crate) fn write(
    generation: &dyn RenderGeneration,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
    writer: &mut StageWriter,
    warnings: &dyn Fn(Warning),
) -> Result<BTreeMap<String, String>> {
    let families = projection::families(index)
        .into_iter()
        .map(|(path, members)| {
            let entries = members
                .into_iter()
                .map(|member| {
                    details
                        .get(member)
                        .ok_or_else(|| InternalError::MissingDetail {
                            path: member.to_owned(),
                        })
                })
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(Family {
                path: path.to_owned(),
                entries,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let cancellation = writer.cancellation();
    let encodings = Encodings {
        slots: families
            .into_iter()
            .map(|family| Slot {
                path: family.path.clone(),
                state: Mutex::new(State::Waiting(family)),
            })
            .collect(),
        cancellation: cancellation.as_ref(),
    };
    let mut writes = Writes {
        encodings: &encodings,
        writer,
        warnings,
        ids: BTreeMap::new(),
        written: 0,
        outcome: Ok(()),
    };
    generation.schedule_comparison_stream(&encodings, &mut writes);
    writes.outcome?;
    if writes.written != encodings.slots.len() {
        return Err(InternalError::IncompleteDetails.into());
    }
    Ok(writes.ids)
}

struct Family<'a> {
    path: String,
    entries: Vec<&'a EntryDetail>,
}

/// Worker side: each task encodes one family and owns only its slot.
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
        let State::Waiting(family) = mem::replace(&mut *state, State::Taken) else {
            return;
        };
        if self.cancellation.requested() {
            *state = State::Cancelled;
            return;
        }
        let warned = Cell::new(false);
        let encoded = tracing::info_span!("detail.build").in_scope(|| {
            detail_encoding::family(&family.entries, FamilyOutput::Build, &|_| {
                warned.set(true);
            })
        });
        *state = State::Encoded(encoded.map(|encoded| (encoded, warned.get())));
    }
}

/// One family in path order, before and after its encoding.
struct Slot<'a> {
    path: String,
    state: Mutex<State<'a>>,
}

impl<'a> Slot<'a> {
    fn lock(&self) -> MutexGuard<'_, State<'a>> {
        self.state.lock().unwrap_or_else(|error| error.into_inner())
    }
}

enum State<'a> {
    /// The family before its task encodes it.
    Waiting(Family<'a>),
    /// The encoded file and its size warning flag, or the encoding error, until this
    /// thread writes them.
    Encoded(std::result::Result<(EncodedDetail, bool), EncodeError>),
    /// The command was cancelled before this family's task started.
    Cancelled,
    /// The task took the family, or this thread took the encoding.
    Taken,
}

/// Calling-thread side: write each encoded family, and its `detail-size` warning, in
/// path order. A failed write stops the stream, so no later family is written. A failed
/// encoding stops it too: `identity::encoded_detail` reports a family file above the
/// size limit as `Error::FamilyTooLarge`.
struct Writes<'e, 'a, 'w> {
    encodings: &'e Encodings<'a>,
    writer: &'w mut StageWriter,
    warnings: &'w dyn Fn(Warning),
    ids: BTreeMap<String, String>,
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
        let (encoded, warned) = match mem::replace(&mut *slot.lock(), State::Taken) {
            State::Encoded(result) => match result {
                Ok(encoded) => encoded,
                Err(source) => return identity::encoded_detail(Err(source)).map(|_| ()),
            },
            State::Cancelled => return Err(Error::Cancelled),
            State::Waiting(_) | State::Taken => return Err(InternalError::IncompleteDetails.into()),
        };
        if warned {
            (self.warnings)(Warning {
                code: "detail-size",
                subject: WarningSubject::Entry(slot.path.clone()),
                message: detail_encoding::FAMILY_SIZE_WARNING.into(),
            });
        }
        self.writer.write(&file_path(&slot.path), &encoded.bytes)?;
        self.ids.insert(slot.path.clone(), encoded.detail_id);
        Ok(())
    }
}
