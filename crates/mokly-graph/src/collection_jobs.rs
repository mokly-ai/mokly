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
    dropped: BTreeSet<usize>,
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
        if let Some((charge, result)) = encoded {
            outputs.bytes = outputs.bytes.saturating_add(charge);
            outputs.encoded.insert(index, (charge, result));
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
    /// Remove the facts and any encoded input for this route.
    pub(crate) fn take(&self, index: usize) -> Option<Completed> {
        let mut outputs = self
            .outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let view = outputs.views.remove(&index)?;
        outputs.dropped.remove(&index);
        let encoded = outputs.encoded.remove(&index).map(|(charge, result)| {
            outputs.bytes -= charge;
            result
        });
        Some(Completed { view, encoded })
    }

    /// Drop waiting inputs that can never fit. Return the queued charge and
    /// whether the completed index still waits with a dropped input.
    pub(crate) fn discard_waiting(
        &self,
        next: usize,
        completed: usize,
        collector: &dyn ComparisonCollector,
    ) -> (usize, bool) {
        let mut outputs = self
            .outputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let Outputs {
            encoded,
            dropped,
            bytes,
            ..
        } = &mut *outputs;
        encoded.retain(|index, (charge, _)| {
            if *index <= next || *charge == 0 || collector.may_keep(*charge) {
                return true;
            }
            *bytes -= *charge;
            dropped.insert(*index);
            false
        });
        (*bytes, dropped.contains(&completed))
    }
}
