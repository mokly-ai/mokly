//! Indexed read decisions and the bounded lead buffer without worker scheduling.

use mokly_model::review_affected::ReviewSide::{After, Before};

use super::{Grant, LeadBuffer, PassReadState};
use crate::pass_lead_buffer::{ChargedLead, LeadInput};

/// More cores than any capacity of these tests, so lead reads run at every capacity.
const CORES: usize = 8;

fn state(
    capacity: usize,
    remaining: [usize; 2],
    candidates: impl IntoIterator<Item = usize>,
) -> PassReadState<usize> {
    PassReadState::new(capacity, CORES, remaining, LeadBuffer::new(candidates, 10))
}

#[test]
fn shared_mode_reserves_capacity_for_each_side() {
    for (capacity, base, head) in [(3, 1, 2), (4, 2, 2)] {
        let mut state = state(capacity, [3, 3], []);
        for (side, limit) in [(Before, base), (After, head)] {
            for index in 0..limit {
                state.enqueue(side, index);
                assert_eq!(state.grant(side, index, false), Some(Grant::Read));
            }
            state.enqueue(side, limit);
            assert_eq!(state.grant(side, limit, false), None);
        }
        assert_eq!(state.active(), [base, head]);
    }
}

#[test]
fn a_finished_side_gives_one_permit_per_220_remaining_reads_up_to_capacity() {
    for (tail, limit) in [(219, 3), (220, 4), (439, 4), (440, 5), (880, 6)] {
        let mut state = state(6, [1, tail + 3], []);
        for index in 0..3 {
            state.enqueue(After, index);
            assert_eq!(state.grant(After, index, false), Some(Grant::Read));
        }
        state.enqueue(After, 3);
        assert_eq!(state.grant(After, 3, false), None);
        state.enqueue(Before, 0);
        assert_eq!(state.grant(Before, 0, false), Some(Grant::Read));
        for index in 3..limit.min(5) {
            state.enqueue(After, index);
            assert_eq!(state.grant(After, index, false), Some(Grant::Read));
        }
        let next = limit.min(5);
        state.enqueue(After, next);
        assert_eq!(state.grant(After, next, false), None);
        state.release(Before);
        assert_eq!(
            state.grant(After, next, false),
            (limit == 6).then_some(Grant::Read)
        );
        state.enqueue(After, limit);
        assert_eq!(state.grant(After, limit, false), None);
        assert_eq!(state.active(), [0, limit], "head tail {tail}");
    }
}

#[test]
fn a_lead_read_counts_as_started_when_the_base_takes_idle_capacity() {
    let mut state = state(3, [223, 1], [3]);
    state.enqueue(Before, 0);
    assert_eq!(state.grant(Before, 0, false), Some(Grant::Read));
    state.enqueue(Before, 2);
    assert_eq!(state.grant(Before, 2, false), Some(Grant::Lead(3)));
    state.enqueue(Before, 1);
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Read));
    assert_eq!(state.grant(Before, 2, false), None);
}

#[test]
fn the_exclusive_owner_hands_over_only_after_its_waiting_reads_start_and_finish() {
    let mut state = state(1, [2, 2], []);
    state.enqueue(After, 1);
    state.enqueue(Before, 0);
    state.enqueue(Before, 2);
    assert_eq!(state.grant(Before, 0, false), None);
    assert_eq!(state.grant(After, 1, false), Some(Grant::Read));
    assert_eq!(state.grant(Before, 0, false), None);
    state.release(After);
    assert_eq!(state.grant(Before, 0, false), Some(Grant::Read));

    state.enqueue(After, 3);
    assert_eq!(state.grant(After, 3, false), None);
    state.release(Before);
    assert_eq!(state.grant(After, 3, false), None);
    assert_eq!(state.grant(Before, 2, false), Some(Grant::Read));
    state.release(Before);
    assert_eq!(state.grant(After, 3, false), Some(Grant::Read));
}

#[test]
fn a_side_grants_its_smallest_waiting_index_first() {
    let mut state = state(4, [2, 2], []);
    for side in [Before, After] {
        state.enqueue(side, 9);
        state.enqueue(side, 4);
        assert_eq!(state.grant(side, 9, false), None);
        assert_eq!(state.grant(side, 4, false), Some(Grant::Read));
        assert_eq!(state.grant(side, 9, false), Some(Grant::Read));
    }
}

#[test]
fn a_base_waiter_leads_beyond_admission_when_head_has_room_and_no_waiter() {
    let mut state = state(2, [2, 3], [1, 3, 5]);
    state.lead.admit(2);
    state.lead.admit(0);
    state.enqueue(Before, 0);
    state.enqueue(Before, 1);
    assert_eq!(state.grant(Before, 0, false), Some(Grant::Read));

    state.enqueue(After, 2);
    assert_eq!(state.grant(Before, 1, false), None);
    assert_eq!(state.grant(After, 2, false), Some(Grant::Read));
    assert_eq!(state.grant(Before, 1, false), None);
    state.release(After);
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Lead(3)));

    state.lead.admit(3);
    assert_eq!(state.lead.take(3), LeadInput::Loading);
    state.lead.complete(3, None);
    state.release_lead(1);
    assert_eq!(state.lead.take(3), LeadInput::Available(None));
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Lead(5)));
}

#[test]
fn the_exclusive_head_keeps_its_permit_until_lead_charge_reaches_the_bound() {
    let mut state = state(1, [1, 3], [2, 3, 4]);
    state.enqueue(Before, 1);
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Lead(2)));
    state.lead.complete(
        2,
        Some(ChargedLead {
            packed: 2,
            bytes: 9,
        }),
    );
    state.release_lead(1);
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Lead(3)));
    state.lead.complete(
        3,
        Some(ChargedLead {
            packed: 3,
            bytes: 4,
        }),
    );
    state.release_lead(1);

    assert_eq!(state.grant(Before, 1, false), Some(Grant::Read));
    assert_eq!(state.lead.take(3), LeadInput::Available(Some(3)));
    assert_eq!(state.lead.take(2), LeadInput::Available(Some(2)));
    assert_eq!(state.lead.counts(), (2, 13));
}

#[test]
fn stopping_bypasses_the_queue_without_consuming_a_permit_or_starting_lead_work() {
    let mut state = state(1, [2, 2], [3]);
    state.enqueue(Before, 0);
    state.enqueue(Before, 1);
    assert_eq!(state.grant(Before, 1, true), Some(Grant::Stopped));
    assert_eq!(state.grant(Before, 0, true), Some(Grant::Stopped));
    state.enqueue(After, 2);
    assert_eq!(state.grant(After, 2, true), Some(Grant::Stopped));
    assert_eq!(state.active(), [0, 0]);
    assert_eq!(state.lead.counts(), (0, 0));
}

#[test]
fn lead_reads_run_at_capacity_one_or_below_the_core_count() {
    for (capacity, cores, leads) in [
        (1, 1, true),
        (1, 4, true),
        (2, 4, true),
        (3, 4, true),
        (4, 4, false),
        (4, 2, false),
    ] {
        let mut state: PassReadState<usize> =
            PassReadState::new(capacity, cores, [4, 4], LeadBuffer::new([9], 10));
        for index in 0..capacity / 2 {
            state.enqueue(Before, index);
            assert_eq!(state.grant(Before, index, false), Some(Grant::Read));
        }
        state.enqueue(Before, 5);
        assert_eq!(
            state.grant(Before, 5, false),
            leads.then_some(Grant::Lead(9)),
            "capacity {capacity}, cores {cores}"
        );
    }
}

#[test]
fn a_lead_read_does_not_hold_back_the_next_base_waiter() {
    let mut state = state(2, [4, 4], [7]);
    state.enqueue(Before, 0);
    assert_eq!(state.grant(Before, 0, false), Some(Grant::Read));
    state.enqueue(Before, 1);
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Lead(7)));
    state.enqueue(Before, 2);
    assert_eq!(state.grant(Before, 2, false), None);

    state.release(Before);
    assert_eq!(state.grant(Before, 2, false), Some(Grant::Read));

    state.enqueue(Before, 3);
    state.release_lead(1);
    state.release(Before);
    assert_eq!(state.grant(Before, 3, false), None);
    assert_eq!(state.grant(Before, 1, false), Some(Grant::Read));
    assert_eq!(state.active(), [1, 0]);
}
