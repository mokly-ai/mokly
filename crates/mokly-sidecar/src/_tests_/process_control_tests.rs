//! A fake wait exposes the shutdown boundary without sleeping or spawning.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock, Weak, mpsc};

use mokly_platform::error::Error;
use mokly_platform::processes::ProcessGroupMock;
use unimock::{MockFn, Unimock, matching};

use crate::process_clock::WaitMock;
use crate::process_control::ProcessControl;
use crate::workers::WorkerControl;

#[test]
fn a_process_that_survives_the_shared_deadline_is_killed_and_awaited() {
    let mock = Unimock::new((
        WaitMock::exited
            .next_call(matching!(_, 2_100))
            .returns(false),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
        WaitMock::exited_after_kill
            .next_call(matching!(_))
            .returns(()),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
    ));
    let (sender, receiver) = mpsc::sync_channel(2);
    let (_exited_sender, exited) = mpsc::sync_channel(1);
    let (_drained_sender, drained) = mpsc::sync_channel(1);
    let control: Box<dyn WorkerControl> = Box::new(ProcessControl {
        memory: Arc::new(Unimock::new(())),
        discover_memory: Arc::new(AtomicBool::new(false)),
        startup: Default::default(),
        ended: Mutex::new(false),
        group: Arc::new(mock.clone()),
        outgoing: sender,
        exited: Mutex::new(exited),
        drained: Mutex::new(drained),
        clock: Arc::new(mock.clone()),
    });
    control.shutdown().unwrap();
    let encoded = receiver.recv().unwrap();
    let frame: serde_json::Value = serde_json::from_slice(&encoded).unwrap();
    assert_eq!(frame["method"], "shutdown");
    assert!(frame["id"].as_u64().unwrap() <= 9_007_199_254_740_991);
    control.finish(2_100).unwrap();
}

#[test]
fn an_open_stderr_pipe_cannot_extend_the_shared_deadline() {
    let mock = Unimock::new((
        WaitMock::exited
            .next_call(matching!(_, 2_100))
            .answers(&|_, receiver, _| {
                assert!(matches!(
                    receiver.try_recv(),
                    Err(mpsc::TryRecvError::Disconnected)
                ));
                true
            }),
        WaitMock::drained
            .next_call(matching!(_, 2_100))
            .answers(&|_, receiver, _| {
                assert!(matches!(
                    receiver.try_recv(),
                    Err(mpsc::TryRecvError::Empty)
                ));
                false
            }),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
    ));
    let (outgoing, _frames) = mpsc::sync_channel(2);
    let exited = {
        let (_exited_sender, exited) = mpsc::sync_channel(1);
        exited
    };
    let (_never_drained, drained) = mpsc::sync_channel(1);
    let control: Box<dyn WorkerControl> = Box::new(ProcessControl {
        memory: Arc::new(Unimock::new(())),
        discover_memory: Arc::new(AtomicBool::new(false)),
        startup: Default::default(),
        ended: Mutex::new(false),
        group: Arc::new(mock.clone()),
        outgoing,
        exited: Mutex::new(exited),
        drained: Mutex::new(drained),
        clock: Arc::new(mock),
    });
    control.finish(2_100).unwrap();
}

#[test]
fn graceful_completion_waits_for_exit_and_drain_with_one_deadline() {
    let mock = Unimock::new((
        WaitMock::exited
            .next_call(matching!(_, 2_100))
            .returns(true),
        WaitMock::drained
            .next_call(matching!(_, 2_100))
            .returns(true),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
    ));
    let (outgoing, _frames) = mpsc::sync_channel(2);
    let (_exited_sender, exited) = mpsc::sync_channel(1);
    let (_drained_sender, drained) = mpsc::sync_channel(1);
    let control: Box<dyn WorkerControl> = Box::new(ProcessControl {
        memory: Arc::new(Unimock::new(())),
        discover_memory: Arc::new(AtomicBool::new(false)),
        startup: Default::default(),
        ended: Mutex::new(false),
        group: Arc::new(mock.clone()),
        outgoing,
        exited: Mutex::new(exited),
        drained: Mutex::new(drained),
        clock: Arc::new(mock),
    });
    control.finish(2_100).unwrap();
}

/// The control of a process whose exit and drain are confirmed.
fn exited(mock: &Unimock) -> ProcessControl {
    let (outgoing, _frames) = mpsc::sync_channel(2);
    let (_exited_sender, exited) = mpsc::sync_channel(1);
    let (_drained_sender, drained) = mpsc::sync_channel(1);
    ProcessControl {
        memory: Arc::new(Unimock::new(())),
        discover_memory: Arc::new(AtomicBool::new(false)),
        startup: Default::default(),
        ended: Mutex::new(false),
        group: Arc::new(mock.clone()),
        outgoing,
        exited: Mutex::new(exited),
        drained: Mutex::new(drained),
        clock: Arc::new(mock.clone()),
    }
}

#[test]
fn no_signal_follows_the_last_kill_of_a_finished_process() {
    let kills = Arc::new(AtomicUsize::new(0));
    let sent = kills.clone();
    let mock = Unimock::new((
        WaitMock::exited.each_call(matching!(_, _)).returns(true),
        WaitMock::drained.each_call(matching!(_, _)).returns(true),
        ProcessGroupMock::kill
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                sent.fetch_add(1, Ordering::SeqCst);
                Ok(())
            })),
    ));
    let control = exited(&mock);
    control.finish(2_100).unwrap();
    assert_eq!(kills.load(Ordering::SeqCst), 1);
    control.kill().unwrap();
    control.finish(2_100).unwrap();
    drop(control);
    assert_eq!(kills.load(Ordering::SeqCst), 1);
}

#[test]
fn a_failed_last_kill_keeps_the_confirmed_exit_and_comes_again_from_the_drop() {
    let mock = Unimock::new((
        WaitMock::exited.next_call(matching!(_, _)).returns(true),
        WaitMock::drained.next_call(matching!(_, _)).returns(true),
        ProcessGroupMock::kill.next_call(matching!()).answers(&|_| {
            Err(Error::Locked {
                path: "tree".into(),
            })
        }),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
    ));
    let control = exited(&mock);
    control.finish(2_100).unwrap();
    assert!(!control.tree_ended());
}

#[test]
fn each_kill_keeps_every_other_kill_out() {
    let control: Arc<OnceLock<Weak<ProcessControl>>> = Arc::default();
    let current = control.clone();
    let held = Arc::new(Mutex::new(Vec::new()));
    let seen = held.clone();
    let mock = Unimock::new((
        WaitMock::exited.each_call(matching!(_, _)).returns(true),
        WaitMock::drained.each_call(matching!(_, _)).returns(true),
        ProcessGroupMock::kill
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let control = current.get().unwrap().upgrade().unwrap();
                seen.lock().unwrap().push(control.ended.try_lock().is_err());
                Ok(())
            }))
            .n_times(2),
    ));
    let finished = Arc::new(exited(&mock));
    assert!(control.set(Arc::downgrade(&finished)).is_ok());
    finished.kill().unwrap();
    assert!(!finished.tree_ended());
    finished.finish(2_100).unwrap();
    assert!(finished.tree_ended());
    assert_eq!(*held.lock().unwrap(), [true, true]);
}

#[test]
fn a_kill_in_progress_ends_before_the_control_tells_who_ended_the_process() {
    let (entered, killing) = mpsc::sync_channel(0);
    let (finish, finished) = mpsc::sync_channel::<()>(0);
    let finished = Mutex::new(finished);
    let killed = Arc::new(AtomicBool::new(false));
    let (ends, told) = (killed.clone(), killed.clone());
    let mock = Unimock::new((
        ProcessGroupMock::kill
            .next_call(matching!())
            .answers_arc(Arc::new(move |_| {
                entered.send(()).unwrap();
                finished.lock().unwrap().recv().unwrap();
                ends.store(true, Ordering::SeqCst);
                Ok(())
            })),
        ProcessGroupMock::root_killed
            .next_call(matching!())
            .answers_arc(Arc::new(move |_| told.load(Ordering::SeqCst))),
        ProcessGroupMock::kill
            .next_call(matching!())
            .returns(Ok(())),
    ));
    let control = exited(&mock);
    std::thread::scope(|scope| {
        let kill = scope.spawn(|| control.kill());
        killing.recv().unwrap();
        let answer = scope.spawn(|| control.killed());
        finish.send(()).unwrap();
        assert!(answer.join().unwrap());
        kill.join().unwrap().unwrap();
    });
}
