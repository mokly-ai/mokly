//! Wait for side permits and publish completed lead reads under one lock.

use std::cell::Cell;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};

use mokly_graph::collection_input::EncodedComparisonDocument;
use mokly_model::review_affected::ReviewSide;

use crate::capture_weight::DEFAULT_HEAD_CAPTURE_BYTES;
use crate::pass_lead_buffer::{ChargedLead, LeadBuffer, LeadInput};
use crate::pass_read_state::{Grant, PassReadState};

thread_local! {
    static HELD_PERMIT: Cell<bool> = const { Cell::new(false) };
}

type State = PassReadState<EncodedComparisonDocument>;
type Lead = ChargedLead<EncodedComparisonDocument>;

/// Side permits and packed head reads for one Changes build pass.
pub(crate) struct PassReadScheduler {
    state: Mutex<State>,
    changed: Condvar,
    stopped: Arc<AtomicBool>,
}

impl PassReadScheduler {
    pub(crate) fn new(
        capacity: usize,
        cores: usize,
        remaining: [usize; 2],
        candidates: impl IntoIterator<Item = usize>,
        stopped: Arc<AtomicBool>,
    ) -> Self {
        Self {
            state: Mutex::new(PassReadState::new(
                capacity,
                cores,
                remaining,
                LeadBuffer::new(candidates, DEFAULT_HEAD_CAPTURE_BYTES),
            )),
            changed: Condvar::new(),
            stopped,
        }
    }

    /// Admit a slot and take its packed head input as soon as it is ready.
    pub(crate) fn admit(&self, index: usize) -> Option<EncodedComparisonDocument> {
        let mut state = self.state();
        state.lead.admit(index);
        while !self.stopped.load(Ordering::Acquire) {
            match state.lead.take(index) {
                LeadInput::Loading => state = self.wait(state),
                LeadInput::Available(packed) => {
                    if packed.is_some() {
                        self.changed.notify_all();
                    }
                    return packed;
                }
            }
        }
        None
    }

    /// Run a slot read. A nested read uses the permit already held by the thread.
    pub(crate) fn read<T>(
        &self,
        side: ReviewSide,
        index: usize,
        read: impl FnOnce() -> T,
        lead: impl FnMut(usize) -> Option<Lead>,
    ) -> T {
        self.read_with_wait(side, index, read, lead, || {})
    }

    /// Wake readers if installing a packed input stopped validation outside a permit.
    pub(crate) fn notify_if_stopped(&self) {
        if self.stopped.load(Ordering::Acquire) {
            let _state = self.state();
            self.changed.notify_all();
        }
    }

    pub(crate) fn record_counts(&self) {
        let (views, peak_bytes) = self.state().lead.counts();
        let span = tracing::Span::current();
        span.record("lead_views", views as u64);
        span.record("lead_peak_bytes", peak_bytes as u64);
    }

    pub(crate) fn take_packed_heads(&self) -> Vec<(usize, EncodedComparisonDocument)> {
        self.state().lead.drain().collect()
    }

    fn read_with_wait<T>(
        &self,
        side: ReviewSide,
        index: usize,
        read: impl FnOnce() -> T,
        mut lead: impl FnMut(usize) -> Option<Lead>,
        mut before_wait: impl FnMut(),
    ) -> T {
        if HELD_PERMIT.get() {
            return read();
        }
        self.state().enqueue(side, index);
        loop {
            match self.acquire(side, index, &mut before_wait) {
                Grant::Stopped => return read(),
                Grant::Read => {
                    let _permit = Permit::new(self, side, None);
                    return read();
                }
                Grant::Lead(view) => {
                    let mut permit = Permit::new(
                        self,
                        ReviewSide::After,
                        Some(LeadRead {
                            view,
                            waiter: index,
                        }),
                    );
                    permit.packed = lead(view);
                }
            }
        }
    }

    fn acquire(&self, side: ReviewSide, index: usize, before_wait: &mut dyn FnMut()) -> Grant {
        let mut state = self.state();
        loop {
            if let Some(grant) = state.grant(side, index, self.stopped.load(Ordering::Acquire)) {
                self.changed.notify_all();
                return grant;
            }
            before_wait();
            state = self.wait(state);
        }
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|error| error.into_inner())
    }

    fn wait<'a>(&self, state: MutexGuard<'a, State>) -> MutexGuard<'a, State> {
        self.changed
            .wait(state)
            .unwrap_or_else(|error| error.into_inner())
    }
}

/// The head view that a lead read packs and the waiting base read whose thread runs it.
struct LeadRead {
    view: usize,
    waiter: usize,
}

struct Permit<'a> {
    scheduler: &'a PassReadScheduler,
    side: ReviewSide,
    lead: Option<LeadRead>,
    packed: Option<Lead>,
}

impl<'a> Permit<'a> {
    fn new(scheduler: &'a PassReadScheduler, side: ReviewSide, lead: Option<LeadRead>) -> Self {
        HELD_PERMIT.set(true);
        Self {
            scheduler,
            side,
            lead,
            packed: None,
        }
    }
}

impl Drop for Permit<'_> {
    fn drop(&mut self) {
        let mut state = self.scheduler.state();
        if let Some(lead) = &self.lead {
            if self.packed.is_none() {
                self.scheduler.stopped.store(true, Ordering::Release);
            }
            state.lead.complete(lead.view, self.packed.take());
            state.release_lead(lead.waiter);
        } else {
            state.release(self.side);
        }
        HELD_PERMIT.set(false);
        self.scheduler.changed.notify_all();
    }
}

#[cfg(test)]
#[path = "_tests_/pass_read_limit_tests.rs"]
mod pass_read_limit_tests;
