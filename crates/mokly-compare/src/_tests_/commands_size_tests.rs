//! Fake-time install size scans tolerate vanished files and run once per second,
//! and at once when the free space of the volume shows a fast writer.

use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_git::control::{CancellationMock, ClockMock};
use unimock::{MockFn, Unimock, matching};

use crate::cache_types::StorageMock;
use crate::commands::{Child, ChildMock, Command, Commands, Output, SpawnerMock, TimedCommands};
use crate::error::{Error, InternalError, Result};

#[test]
fn vanished_nodes_do_not_kill_an_install_or_trigger_a_scan_on_every_poll() {
    let child: Box<dyn Child> = Box::new(Unimock::new((
        ChildMock::poll.next_call(matching!()).returns(Ok(false)),
        ChildMock::poll.next_call(matching!()).returns(Ok(false)),
        ChildMock::poll.next_call(matching!()).returns(Ok(true)),
        ChildMock::finish.next_call(matching!()).returns(Ok(Output {
            success: true,
            status: Some(0),
            stdout: vec![],
        })),
    )));
    let clock = Unimock::new((
        ClockMock::now
            .next_call(matching!())
            .returns(Duration::ZERO),
        ClockMock::now
            .next_call(matching!())
            .returns(Duration::ZERO),
        ClockMock::pause.next_call(matching!(_)).returns(()),
        ClockMock::now
            .next_call(matching!())
            .returns(Duration::from_millis(999)),
        ClockMock::pause.next_call(matching!(_)).returns(()),
        ClockMock::now
            .next_call(matching!())
            .returns(Duration::from_secs(1)),
    ));
    let storage = Unimock::new((
        StorageMock::size
            .next_call(matching!(_, 100))
            .returns(Err(Error::Internal(InternalError::Io {
                source: std::io::Error::from(std::io::ErrorKind::NotFound),
            }))),
        StorageMock::size
            .next_call(matching!(_, 100))
            .returns(Ok(10)),
        StorageMock::free
            .each_call(matching!(_))
            .answers(&|_, _| Ok(1000)),
    ));
    let commands: &dyn Commands = &TimedCommands {
        spawner: Arc::new(Unimock::new(
            SpawnerMock::spawn
                .next_call(matching!(_))
                .returns(Ok(child)),
        )),
        clock: Arc::new(clock),
        storage: Arc::new(storage),
        cancellation: Arc::new(Unimock::new(
            CancellationMock::cancelled
                .each_call(matching!())
                .returns(false),
        )),
    };
    assert!(
        commands
            .run(&Command {
                program: "npm".into(),
                args: vec![],
                scripts: false,
                directory: "/private".into(),
                timeout: Duration::from_secs(120),
                byte_limit: Some(100),
                size_root: None,
                cache: None,
                node: None,
            })
            .is_ok()
    );
}

/// Runs an install that exits after `exit` milliseconds with a bound of 100
/// bytes. `free` and `size` answer for a time in milliseconds, and each count
/// takes `walk` milliseconds. Returns the result and the start of each count.
fn supervise(
    exit: u64,
    walk: u64,
    free: fn(u64) -> Result<u64>,
    size: fn(u64) -> Result<u64>,
) -> (Result<Vec<u8>>, Vec<u64>) {
    let time = Arc::new(AtomicU64::new(0));
    let counts = Arc::new(Mutex::new(vec![]));
    let read = |time: &Arc<AtomicU64>| {
        let time = time.clone();
        move || time.load(Ordering::SeqCst)
    };
    let (polled, clocked, sampled) = (read(&time), read(&time), read(&time));
    let (paused, walked, counted) = (time.clone(), time.clone(), counts.clone());
    let child = Unimock::new((
        ChildMock::poll
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| Ok(polled() >= exit))),
        ChildMock::finish.each_call(matching!()).answers(&|_| {
            Ok(Output {
                success: true,
                status: Some(0),
                stdout: vec![],
            })
        }),
        ChildMock::kill.each_call(matching!()).answers(&|_| Ok(())),
        ChildMock::abandon.each_call(matching!()).answers(&|_| ()),
    ))
    .no_verify_in_drop();
    let child: Box<dyn Child> = Box::new(child);
    let commands: &dyn Commands = &TimedCommands {
        spawner: Arc::new(Unimock::new(
            SpawnerMock::spawn
                .some_call(matching!(_))
                .returns(Ok(child)),
        )),
        clock: Arc::new(Unimock::new((
            ClockMock::now
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| Duration::from_millis(clocked()))),
            ClockMock::pause
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, duration| {
                    paused.fetch_add(duration.as_millis() as u64, Ordering::SeqCst);
                })),
        ))),
        storage: Arc::new(Unimock::new((
            StorageMock::free
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    assert_eq!(path, Path::new("/private/copy"));
                    free(sampled())
                })),
            StorageMock::size
                .each_call(matching!(_, 100))
                .answers_arc(Arc::new(move |_, _, _| {
                    let start = walked.fetch_add(walk, Ordering::SeqCst);
                    counted.lock().unwrap().push(start);
                    size(start)
                })),
        ))),
        cancellation: Arc::new(Unimock::new(
            CancellationMock::cancelled
                .each_call(matching!())
                .returns(false),
        )),
    };
    let result = commands.run(&Command {
        program: "npm".into(),
        args: vec![],
        scripts: false,
        directory: "/private/copy/app".into(),
        timeout: Duration::from_secs(120),
        byte_limit: Some(100),
        size_root: Some("/private/copy".into()),
        cache: None,
        node: None,
    });
    let counts = counts.lock().unwrap().clone();
    (result, counts)
}

#[test]
fn a_fall_of_the_free_space_past_the_rest_of_the_bound_stops_the_install_at_once() {
    let (result, counts) = supervise(
        900,
        0,
        |now| Ok(if now < 300 { 1000 } else { 940 }),
        |now| match now {
            0 => Ok(40),
            _ => Err(Error::CacheLimit { limit: 100 }),
        },
    );
    assert!(result.is_ok());
    assert_eq!(counts, [0]);
    let (result, counts) = supervise(
        900,
        0,
        |now| Ok(if now < 300 { 1000 } else { 939 }),
        |now| match now {
            0 => Ok(40),
            _ => Err(Error::CacheLimit { limit: 100 }),
        },
    );
    assert!(matches!(result, Err(Error::CacheLimit { limit: 100 })));
    assert_eq!(counts, [0, 300]);
}

#[test]
fn another_writer_on_the_volume_causes_only_paused_counts_and_never_a_failure() {
    let falling = |now| Ok(1_000_000_000 - now * 1000);
    let (result, counts) = supervise(400, 0, falling, |_| Ok(90));
    assert!(result.is_ok());
    assert_eq!(counts, [0, 5, 105, 205, 305]);
    let (result, counts) = supervise(1500, 300, falling, |_| Ok(90));
    assert!(result.is_ok());
    assert_eq!(counts, [0, 305, 905, 1210]);
}

#[test]
fn a_volume_that_reports_no_free_space_keeps_the_count_of_each_second() {
    let (result, counts) = supervise(
        2500,
        0,
        |_| {
            Err(Error::Internal(InternalError::Io {
                source: std::io::Error::from(std::io::ErrorKind::Unsupported),
            }))
        },
        |_| Ok(90),
    );
    assert!(result.is_ok());
    assert_eq!(counts, [0, 1000, 2000]);
}

#[test]
fn a_failed_early_count_leaves_the_install_to_the_count_of_the_second() {
    let (result, counts) = supervise(
        1500,
        0,
        |now| Ok(if now < 300 { 1000 } else { 0 }),
        |now| match now {
            300 => Err(Error::UnsafeCache {
                path: "/private/socket".into(),
            }),
            _ => Ok(0),
        },
    );
    assert!(result.is_ok());
    assert_eq!(counts, [0, 300, 1000]);
}

#[test]
fn an_early_count_neither_hides_a_cancellation_nor_moves_the_count_of_the_second() {
    let (result, counts) = supervise(
        300,
        0,
        |now| Ok(if now < 300 { 1000 } else { 0 }),
        |now| match now {
            0 => Ok(0),
            _ => Err(Error::Cancelled),
        },
    );
    assert!(matches!(result, Err(Error::Cancelled)));
    assert_eq!(counts, [0, 300]);
    let (result, counts) = supervise(
        2500,
        0,
        |now| Ok(if now < 995 { 1000 } else { 0 }),
        |_| Ok(90),
    );
    assert!(result.is_ok());
    assert_eq!(counts, [0, 995, 1000, 2000]);
}
