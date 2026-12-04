//! Decide which indexed view read can start without consulting threads or clocks.

use std::collections::BTreeSet;

use mokly_model::review_affected::ReviewSide;
use mokly_model::review_affected::ReviewSide::{After, Before};

use crate::pass_lead_buffer::LeadBuffer;

/// A root change costs about 2.6 seconds of sidecar time, or about 220 renders.
const READS_PER_ROOT_CHANGE: usize = 220;

/// The work a waiting thread can start.
#[derive(Debug, Eq, PartialEq)]
pub(crate) enum Grant {
    Stopped,
    Read,
    Lead(usize),
}

enum Mode {
    Exclusive(ReviewSide),
    Shared([usize; 2]),
}

pub(crate) struct PassReadState<T> {
    capacity: usize,
    mode: Mode,
    remaining: [usize; 2],
    active: [usize; 2],
    waiting: [BTreeSet<usize>; 2],
    pub(crate) lead: LeadBuffer<T>,
}

impl<T> PassReadState<T> {
    pub(crate) fn new(capacity: usize, remaining: [usize; 2], lead: LeadBuffer<T>) -> Self {
        let capacity = capacity.max(1);
        let base = capacity / 2;
        let mut state = Self {
            capacity,
            mode: if capacity == 1 {
                Mode::Exclusive(After)
            } else {
                Mode::Shared([base, capacity - base])
            },
            remaining,
            active: [0; 2],
            waiting: Default::default(),
            lead,
        };
        state.move_capacity(0);
        state.move_capacity(1);
        state
    }

    pub(crate) fn enqueue(&mut self, side: ReviewSide, index: usize) {
        self.waiting[position(side)].insert(index);
    }

    pub(crate) fn grant(&mut self, side: ReviewSide, index: usize, stopped: bool) -> Option<Grant> {
        let position = position(side);
        if stopped {
            self.waiting[position].remove(&index);
            return Some(Grant::Stopped);
        }
        self.handover();
        if self.waiting[position].first() == Some(&index) && self.can_start(side) {
            self.waiting[position].remove(&index);
            self.start(side);
            return Some(Grant::Read);
        }
        if side == Before
            && self.waiting[1].is_empty()
            && self.can_start(After)
            && let Some(index) = self.lead.claim()
        {
            self.start(After);
            return Some(Grant::Lead(index));
        }
        None
    }

    pub(crate) fn release(&mut self, side: ReviewSide) {
        self.active[position(side)] -= 1;
    }

    #[cfg(test)]
    pub(crate) fn active(&self) -> [usize; 2] {
        self.active
    }

    fn can_start(&self, side: ReviewSide) -> bool {
        let active = self.active[0] + self.active[1];
        active < self.capacity
            && match self.mode {
                Mode::Exclusive(owner) => owner == side,
                Mode::Shared(limits) => self.active[position(side)] < limits[position(side)],
            }
    }

    fn start(&mut self, side: ReviewSide) {
        let position = position(side);
        self.active[position] += 1;
        self.remaining[position] -= 1;
        self.move_capacity(position);
    }

    fn handover(&mut self) {
        let Mode::Exclusive(owner) = self.mode else {
            return;
        };
        if self.active != [0, 0] || !self.waiting[position(owner)].is_empty() {
            return;
        }
        let other = match owner {
            Before => After,
            After if self.lead.can_claim() => return,
            After => Before,
        };
        if !self.waiting[position(other)].is_empty() {
            self.mode = Mode::Exclusive(other);
        }
    }

    fn move_capacity(&mut self, finished: usize) {
        if let Mode::Shared(limits) = &mut self.mode
            && self.remaining[finished] == 0
        {
            let other = 1 - finished;
            let extra = self.remaining[other] / READS_PER_ROOT_CHANGE;
            limits[other] = limits[other].saturating_add(extra).min(self.capacity);
        }
    }
}

fn position(side: ReviewSide) -> usize {
    usize::from(side == After)
}

#[cfg(test)]
#[path = "_tests_/pass_read_state_tests.rs"]
mod pass_read_state_tests;
