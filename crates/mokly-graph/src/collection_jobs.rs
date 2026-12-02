//! Per-worker encoding leaves only bounded encoded outputs and validation facts.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex, MutexGuard};

use crate::collection::{CaptureObserver, ComparisonCollector};
use crate::collection_input::{ComparisonEncoder, EncodedComparisonDocument};
use crate::error::Result;
use crate::session::Session;
use crate::session_collection;
use crate::types::{ComparisonDocument, RenderGeneration};
use crate::workers::{ComparisonTask, ComparisonWorker, ValidatedView};

/// Validation facts and any encoded input still available for its turn.
pub(crate) struct Completed {
    pub(crate) view: Result<ValidatedView>,
    pub(crate) encoded: Option<(usize, Result<EncodedComparisonDocument>)>,
}

impl Completed {
    /// Count the encoded bytes charged while this input waits for its turn.
    pub(crate) fn charge(&self) -> usize {
        self.encoded.as_ref().map_or(0, |(charge, _)| *charge)
    }
}

#[derive(PartialEq, Eq)]
enum Outcome {
    Unreported,
    Reported,
    Dropped,
}

/// Retain one record until the ordered turn and the slot release both occur.
struct ViewRecord {
    completed: Option<Completed>,
    outcome: Outcome,
    released: bool,
}

impl ViewRecord {
    fn charge(&self) -> usize {
        self.completed.as_ref().map_or(0, Completed::charge)
    }

    fn discard(&mut self) {
        if let Some(completed) = &mut self.completed {
            completed.encoded = None;
        }
        self.outcome = Outcome::Dropped;
    }
}

/// Keep each view's result and index only the reported inputs that still carry a charge.
#[derive(Default)]
pub(crate) struct Outputs {
    records: BTreeMap<usize, ViewRecord>,
    waiting: BTreeSet<usize>,
    /// Unreported inputs still occupy their own worker slots.
    bytes: usize,
}

impl Outputs {
    fn discard_waiting(&mut self, collector: &dyn ComparisonCollector) {
        self.waiting.retain(|index| {
            let Some(record) = self.records.get_mut(index) else {
                return false;
            };
            let charge = record.charge();
            if collector.may_keep(charge) {
                return true;
            }
            record.discard();
            self.bytes -= charge;
            false
        });
    }
}

/// Capture jobs share an indexed queue with their ordered consumer.
pub(crate) struct Jobs<'a> {
    pub(crate) session: &'a Session,
    pub(crate) routes: Vec<String>,
    pub(crate) encoder: Arc<dyn ComparisonEncoder>,
    pub(crate) observer: Option<Arc<dyn CaptureObserver>>,
    pub(crate) outputs: Mutex<Outputs>,
}

impl ComparisonTask for Jobs<'_> {
    fn run(&self, index: usize) {
        let route = &self.routes[index];
        let input = self.session.input(route);
        let (view, encoded) = match input {
            Ok(input) => {
                if let Some(observer) = &self.observer {
                    observer.rendered();
                }
                let view = session_collection::view(route, &input);
                self.session.offer_captured_document(route, &view.links);
                let encoded = Some(self.session.check_cancelled().and_then(|()| {
                    EncodedComparisonDocument::encode(route, input, self.encoder.as_ref())
                }));
                (Ok(view), encoded)
            }
            Err(error) => (Err(error), None),
        };
        let encoded = encoded.map(|result| {
            let charge = result
                .as_ref()
                .map_or(0, |input| input.retained_bytes(route));
            (charge, result)
        });
        self.lock().records.insert(
            index,
            ViewRecord {
                completed: Some(Completed { view, encoded }),
                outcome: Outcome::Unreported,
                released: false,
            },
        );
    }
}

impl ComparisonWorker for Session {
    fn input(&self, route: &str) -> Result<ComparisonDocument> {
        self.check_cancelled()?;
        self.validation_input(route, true)
    }
}

impl Jobs<'_> {
    fn lock(&self) -> MutexGuard<'_, Outputs> {
        self.outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    /// Admit a completion to the ordered queue and charge any input that still fits.
    pub(crate) fn report(&self, index: usize, collector: &dyn ComparisonCollector) {
        let mut outputs = self.lock();
        let Some(record) = outputs.records.get_mut(&index) else {
            return;
        };
        if record.outcome != Outcome::Unreported {
            return;
        }
        record.outcome = Outcome::Reported;
        let charge = record.charge();
        if charge == 0 {
            return;
        }
        if !collector.may_keep(charge) {
            record.discard();
            return;
        }
        outputs.waiting.insert(index);
        outputs.bytes = outputs.bytes.saturating_add(charge);
    }

    /// Remove the reported facts and any encoded input for this route.
    pub(crate) fn take(&self, index: usize) -> Option<Completed> {
        let mut outputs = self.lock();
        let record = outputs.records.get_mut(&index)?;
        if record.outcome == Outcome::Unreported {
            return None;
        }
        let completed = record.completed.take()?;
        if record.released {
            outputs.records.remove(&index);
        }
        if outputs.waiting.remove(&index) {
            outputs.bytes -= completed.charge();
        }
        Some(completed)
    }

    /// Save a rejection at the ordered turn for a slot that is still held.
    pub(crate) fn mark_dropped(&self, index: usize) {
        if let Some(record) = self.lock().records.get_mut(&index) {
            record.discard();
        }
    }

    /// Drop inputs that no longer fit and decide whether this slot can release.
    pub(crate) fn release(&self, index: usize, collector: &dyn ComparisonCollector) -> bool {
        let mut outputs = self.lock();
        outputs.discard_waiting(collector);
        let queued_bytes = outputs.bytes;
        let record = outputs.records.get_mut(&index);
        let dropped = record
            .as_ref()
            .is_some_and(|record| record.outcome == Outcome::Dropped);
        if !dropped && queued_bytes > collector.remaining() {
            return false;
        }
        if let Some(record) = record {
            if record.completed.is_none() {
                outputs.records.remove(&index);
            } else {
                record.released = true;
            }
        }
        true
    }
}
