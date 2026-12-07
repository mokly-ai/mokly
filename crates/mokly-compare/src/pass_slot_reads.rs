//! Drive the head and base validation inputs for each Changes build slot.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use mokly_graph::collection_input::EncodedComparisonDocument;
use mokly_graph::session::Session;
use mokly_graph::types::RenderGeneration;
use mokly_graph::view_validation::{ViewPassReads, ViewValidation};
use mokly_graph::workers::ComparisonTask;
use mokly_model::review_affected::ReviewSide;

use crate::pass_lead_buffer::ChargedLead;
use crate::pass_read_limit::PassReadScheduler;

#[derive(Clone)]
pub(crate) struct Side {
    pub(crate) session: Session,
    pub(crate) validation: Arc<ViewValidation>,
}

impl Side {
    pub(crate) fn validate_remaining(&self) {
        for route in self.session.plans().keys() {
            if !self.validation.recorded(route) {
                self.validation.read(&self.session, route);
            }
        }
    }
}

pub(crate) struct SlotReads {
    sides: [Side; 2],
    routes: Vec<[Option<String>; 2]>,
    scheduler: PassReadScheduler,
}

impl SlotReads {
    pub(crate) fn new(
        sides: [Side; 2],
        routes: Vec<[Option<String>; 2]>,
        stopped: Arc<AtomicBool>,
    ) -> Self {
        let mut remaining = [0, 0];
        for [before, after] in &routes {
            remaining[0] += usize::from(before.is_some());
            remaining[1] += usize::from(after.is_some());
        }
        let candidates = routes
            .iter()
            .enumerate()
            .filter_map(|(index, routes)| routes[1].as_ref().map(|_| index));
        let scheduler = PassReadScheduler::new(
            sides[0].session.capture_parallelism(),
            sides[0].session.comparison_parallelism(),
            remaining,
            candidates,
            stopped,
        );
        Self {
            sides,
            routes,
            scheduler,
        }
    }

    pub(crate) fn record_counts(&self) {
        self.scheduler.record_counts();
    }

    /// Take the packed heads that did not reach their ordered slots.
    pub(crate) fn take_packed_heads(&self) -> BTreeMap<String, EncodedComparisonDocument> {
        self.scheduler
            .take_packed_heads()
            .into_iter()
            .filter_map(|(index, input)| Some((self.routes[index][1].clone()?, input)))
            .collect()
    }

    fn read<T>(&self, index: usize, side: ReviewSide, read: impl FnOnce() -> T) -> T {
        self.scheduler.read(side, index, read, |index| {
            let head = &self.sides[1];
            let route = self.routes[index][1].as_deref()?;
            let packed = head.validation.read_lead(&head.session, route)?;
            let bytes = packed.retained_bytes(route);
            Some(ChargedLead { packed, bytes })
        })
    }
}

impl ViewPassReads for SlotReads {
    fn run(&self, index: usize, task: &dyn ComparisonTask) {
        let packed = self.scheduler.admit(index);
        let [base, head] = &self.sides;
        let [before, after] = self.routes[index].each_ref().map(Option::as_deref);
        let head_slot = after.and_then(|route| match packed {
            Some(packed) => {
                let base_key = before
                    .and_then(|route| base.session.plans().get(route))
                    .map(|plan| &plan.key);
                let slot = head
                    .validation
                    .install_lead(&head.session, route, packed, base_key);
                self.scheduler.notify_if_stopped();
                slot
            }
            None => self.read(index, ReviewSide::After, || {
                head.validation.read_slot(&head.session, route)
            }),
        });
        let _base_slot = before.and_then(|route| {
            self.read(index, ReviewSide::Before, || {
                base.validation
                    .read_paired_slot(&base.session, route, head_slot.as_ref())
            })
        });
        task.run(index);
    }
}
