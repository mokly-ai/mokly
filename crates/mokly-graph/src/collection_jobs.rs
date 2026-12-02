//! Per-worker encoding leaves only bounded encoded outputs and validation facts.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use crate::collection::ComparisonCollector;
use crate::collection_input::{ComparisonEncoder, EncodedComparisonDocument};
use crate::error::Result;
use crate::session::Session;
use crate::session_collection;
use crate::types::{ComparisonDocument, RenderGeneration};
use crate::workers::{ComparisonTask, ComparisonWorker, ValidatedView};

/// Validation facts and any encoded input still available for its turn.
pub(crate) struct Completed {
    pub(crate) view: Result<ValidatedView>,
    pub(crate) encoded: Option<Result<EncodedComparisonDocument>>,
}

/// Keep facts after dropping bytes and scan only outputs that still have an encoding result.
#[derive(Default)]
pub(crate) struct Outputs {
    views: BTreeMap<usize, Result<ValidatedView>>,
    encoded: BTreeMap<usize, (usize, Result<EncodedComparisonDocument>)>,
    reported: BTreeSet<usize>,
    dropped: BTreeSet<usize>,
    /// Unreported inputs still occupy their own worker slots.
    bytes: usize,
}

/// Capture jobs share an indexed queue with their ordered consumer.
pub(crate) struct Jobs<'a> {
    pub(crate) session: &'a Session,
    pub(crate) routes: Vec<String>,
    pub(crate) encoder: Arc<dyn ComparisonEncoder>,
    pub(crate) outputs: Mutex<Outputs>,
}

impl ComparisonTask for Jobs<'_> {
    fn run(&self, index: usize) {
        let route = &self.routes[index];
        let input = self.session.input(route);
        let (view, encoded) = match input {
            Ok(input) => {
                let view = Ok(session_collection::view(route, &input));
                let encoded = Some(self.session.check_cancelled().and_then(|()| {
                    EncodedComparisonDocument::encode(route, input, self.encoder.as_ref())
                }));
                (view, encoded)
            }
            Err(error) => (Err(error), None),
        };
        let encoded = encoded.map(|result| {
            let charge = result
                .as_ref()
                .map_or(0, |input| input.retained_bytes(route));
            (charge, result)
        });
        let mut outputs = self
            .outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        outputs.views.insert(index, view);
        if let Some(encoded) = encoded {
            outputs.encoded.insert(index, encoded);
        }
    }
}

impl ComparisonWorker for Session {
    fn input(&self, route: &str) -> Result<ComparisonDocument> {
        self.check_cancelled()?;
        self.validation_input(route, true)
    }
}

impl Jobs<'_> {
    /// Admit a completion to the ordered queue. A final drop can release the
    /// slot even if the same report also makes this route ready to consume.
    pub(crate) fn report(&self, index: usize, collector: &dyn ComparisonCollector) -> bool {
        let mut outputs = self
            .outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if !outputs.views.contains_key(&index) || !outputs.reported.insert(index) {
            return outputs.dropped.contains(&index);
        }
        let Some(&(charge, _)) = outputs.encoded.get(&index) else {
            return false;
        };
        if charge == 0 || collector.may_keep(charge) {
            outputs.bytes = outputs.bytes.saturating_add(charge);
            return false;
        }
        outputs.encoded.remove(&index);
        outputs.dropped.insert(index);
        true
    }

    /// Remove the reported facts and any encoded input for this route.
    pub(crate) fn take(&self, index: usize) -> Option<Completed> {
        let mut outputs = self
            .outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if !outputs.reported.remove(&index) {
            return None;
        }
        let view = outputs.views.remove(&index)?;
        outputs.dropped.remove(&index);
        let encoded = outputs.encoded.remove(&index).map(|(charge, result)| {
            outputs.bytes -= charge;
            result
        });
        Some(Completed { view, encoded })
    }

    /// Drop reported inputs that can never fit after the ordered drain.
    /// Return the queued charge and whether this index waits with a dropped input.
    pub(crate) fn discard_waiting(
        &self,
        completed: usize,
        collector: &dyn ComparisonCollector,
    ) -> (usize, bool) {
        let mut outputs = self
            .outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let Outputs {
            encoded,
            reported,
            dropped,
            bytes,
            ..
        } = &mut *outputs;
        encoded.retain(|index, (charge, _)| {
            if !reported.contains(index) || *charge == 0 || collector.may_keep(*charge) {
                return true;
            }
            *bytes -= *charge;
            dropped.insert(*index);
            false
        });
        (*bytes, dropped.contains(&completed))
    }
}
