//! The view pass admits each side up to its read limit.

use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, atomic::AtomicBool};
use std::thread::{self, Scope};

use mokly_model::review_affected::ReviewSide;

use super::PassReadScheduler;

#[derive(Debug, PartialEq, Eq)]
enum ReadState {
    Reading,
    Waiting,
}

struct Read {
    states: Receiver<ReadState>,
    release: Sender<()>,
}

impl Read {
    fn expect(&self, state: ReadState) {
        assert_eq!(self.states.recv().unwrap(), state);
    }

    fn finish(self) {
        self.release.send(()).unwrap();
    }
}

fn start_read<'scope>(
    scope: &'scope Scope<'scope, '_>,
    limit: &'scope PassReadScheduler,
    side: ReviewSide,
    index: usize,
    initial: ReadState,
) -> Read {
    let (announce, states) = mpsc::channel();
    let (release, finish) = mpsc::channel();
    scope.spawn(move || {
        let mut announce_wait = Some(&announce);
        limit.read_with_wait(
            side,
            index,
            || {
                let _ = announce.send(ReadState::Reading);
                let _ = finish.recv();
            },
            |_| None,
            || {
                if let Some(announce) = announce_wait.take() {
                    let _ = announce.send(ReadState::Waiting);
                }
            },
        );
    });
    let read = Read { states, release };
    read.expect(initial);
    read
}

fn scheduler(capacity: usize) -> PassReadScheduler {
    PassReadScheduler::new(capacity, 8, [3, 3], [], Arc::new(AtomicBool::new(false)))
}

#[test]
fn odd_capacity_admits_two_head_reads_and_blocks_the_second_base_read() {
    let limit = scheduler(3);
    thread::scope(|scope| {
        let base = start_read(scope, &limit, ReviewSide::Before, 0, ReadState::Reading);
        let head = start_read(scope, &limit, ReviewSide::After, 0, ReadState::Reading);
        let second_head = start_read(scope, &limit, ReviewSide::After, 1, ReadState::Reading);
        let second_base = start_read(scope, &limit, ReviewSide::Before, 1, ReadState::Waiting);

        base.finish();
        second_base.expect(ReadState::Reading);
        for read in [head, second_head, second_base] {
            read.finish();
        }
    });
}

#[test]
fn even_capacity_admits_two_reads_on_each_side() {
    let limit = scheduler(4);
    thread::scope(|scope| {
        let [base, second_base, head, second_head] = [
            (ReviewSide::Before, 0),
            (ReviewSide::Before, 1),
            (ReviewSide::After, 0),
            (ReviewSide::After, 1),
        ]
        .map(|(side, index)| start_read(scope, &limit, side, index, ReadState::Reading));
        let third_base = start_read(scope, &limit, ReviewSide::Before, 2, ReadState::Waiting);
        let third_head = start_read(scope, &limit, ReviewSide::After, 2, ReadState::Waiting);

        base.finish();
        third_base.expect(ReadState::Reading);
        head.finish();
        third_head.expect(ReadState::Reading);
        for read in [second_base, second_head, third_base, third_head] {
            read.finish();
        }
    });
}

#[test]
fn nested_reads_reuse_the_threads_permit_at_capacity_one() {
    let limit = scheduler(1);
    let unexpected_wait = || panic!("a nested or first read must not wait");
    for (side, active) in [(ReviewSide::Before, [1, 0]), (ReviewSide::After, [0, 1])] {
        let value = limit.read_with_wait(
            side,
            0,
            || {
                limit.read_with_wait(
                    side,
                    1,
                    || {
                        assert_eq!(limit.state().active(), active);
                        7
                    },
                    |_| None,
                    unexpected_wait,
                )
            },
            |_| None,
            unexpected_wait,
        );
        assert_eq!(value, 7);
        assert_eq!(limit.state().active(), [0, 0]);
    }
}

#[test]
fn a_freed_base_permit_starts_the_next_base_read_during_a_lead_read() {
    let limit = PassReadScheduler::new(2, 8, [3, 3], [5], Arc::new(AtomicBool::new(false)));
    thread::scope(|scope| {
        let base = start_read(scope, &limit, ReviewSide::Before, 0, ReadState::Reading);
        let (lead_started, leads) = mpsc::channel();
        let (end_lead, lead_ends) = mpsc::channel::<()>();
        let (announce, leader_states) = mpsc::channel();
        let (release_leader, leader_finish) = mpsc::channel::<()>();
        let scheduler = &limit;
        scope.spawn(move || {
            scheduler.read_with_wait(
                ReviewSide::Before,
                1,
                || {
                    let _ = announce.send(ReadState::Reading);
                    let _ = leader_finish.recv();
                },
                |view| {
                    let _ = lead_started.send(view);
                    let _ = lead_ends.recv();
                    None
                },
                || {},
            );
        });
        assert_eq!(leads.recv().unwrap(), 5);
        let next = start_read(scope, &limit, ReviewSide::Before, 2, ReadState::Waiting);

        base.finish();
        next.expect(ReadState::Reading);

        // A lead read without a packed view stops the pass, so the leader reads without a permit.
        end_lead.send(()).unwrap();
        assert_eq!(leader_states.recv().unwrap(), ReadState::Reading);
        release_leader.send(()).unwrap();
        next.finish();
    });
}
