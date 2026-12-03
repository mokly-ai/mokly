//! Concurrent publish writers fence each stream by its raw byte range.

use std::thread;

use diesel::prelude::*;
use mkc_db::schema::build::builds;
use mkc_store_interface::build_log::BuildLogAppend;
use mkc_store_interface::build_state::{BuildStep, BuildStream};

use super::log_tests::chunk;
use super::support::{attempt, fixture, pid, rc, wait_for_lock};

#[test]
fn concurrent_publish_writers_commit_one_range_and_return_the_winning_offset() {
    let Some(f) = fixture() else { return };
    let b = f.build("main", 1);
    f.schedule(&b);
    let a = attempt(f.now);
    let mut first = f.connection();
    let mut second = f.connection();
    let mut observer = f.connection();
    let second_pid = pid(&mut second);
    let id = b.id;
    let mut first_chunk = chunk(a.operation_id, b"[redacted]".to_vec(), f.now);
    first_chunk.step = Some(BuildStep::Publish);
    let mut competing = first_chunk.clone();
    competing.bytes = b"duplicate".to_vec();
    rc(&mut first, |q| {
        q.start_build(id, &a).unwrap().unwrap();
    });
    diesel::update(builds::table.find(id.0))
        .set(builds::publish_stdout_offset.eq(None::<i64>))
        .execute(&mut first)
        .unwrap();
    let mut worker = None;
    rc(&mut first, |q| {
        assert_eq!(
            q.append_publish_log(id, &first_chunk, 0..68).unwrap(),
            BuildLogAppend::Appended
        );
        worker = Some(thread::spawn(move || {
            rc(&mut second, |q| {
                q.append_publish_log(id, &competing, 0..68).unwrap()
            })
        }));
        wait_for_lock(&mut observer, second_pid);
    });
    assert_eq!(
        worker.unwrap().join().unwrap(),
        BuildLogAppend::OffsetMismatch { current_offset: 68 }
    );

    rc(&mut observer, |q| {
        let mut next = first_chunk.clone();
        next.bytes = b"tail".to_vec();
        assert_eq!(
            q.append_publish_log(id, &next, 69..73).unwrap(),
            BuildLogAppend::OffsetMismatch { current_offset: 68 }
        );
        assert_eq!(
            q.append_publish_log(id, &next, 68..72).unwrap(),
            BuildLogAppend::Appended
        );
        next.stream = BuildStream::Stderr;
        assert_eq!(
            q.append_publish_log(id, &next, 0..4).unwrap(),
            BuildLogAppend::Appended
        );
        let stored = q.build_by_id(id).unwrap().unwrap();
        assert_eq!(
            (
                stored.publish_stdout_offset,
                stored.publish_stderr_offset,
                stored.log_sequence
            ),
            (Some(72), Some(4), 3)
        );
        let log = q.build_log(f.project.id, id, 0, 100).unwrap().unwrap();
        let output: Vec<_> = log
            .chunks
            .iter()
            .map(|chunk| (chunk.sequence, chunk.stream, chunk.bytes.as_slice()))
            .collect();
        assert_eq!(
            output,
            [
                (1, BuildStream::Stdout, b"[redacted]".as_slice()),
                (2, BuildStream::Stdout, b"tail".as_slice()),
                (3, BuildStream::Stderr, b"tail".as_slice()),
            ]
        );
    });
}

#[test]
fn publish_redraw_crossing_the_log_head_stays_whole_and_advances_the_raw_offset() {
    let Some(f) = fixture() else { return };
    let b = f.build("main", 1);
    f.schedule(&b);
    let a = attempt(f.now);
    let mut connection = f.connection();
    rc(&mut connection, |q| {
        q.start_build(b.id, &a).unwrap().unwrap();
        for size in [65_536, 65_536, 65_536, 65_535] {
            assert!(
                q.append_build_log(b.id, &chunk(a.operation_id, vec![b'x'; size], f.now))
                    .unwrap()
            );
        }
        let progress = "é [redacted]\r".as_bytes();
        let mut redraw = chunk(a.operation_id, progress.to_vec(), f.now);
        redraw.step = Some(BuildStep::Publish);
        assert_eq!(
            q.append_publish_log(b.id, &redraw, 0..72).unwrap(),
            BuildLogAppend::Appended
        );
        let stored = q.build_by_id(b.id).unwrap().unwrap();
        assert_eq!(
            (
                stored.log_head_sequence,
                stored.log_sequence,
                stored.publish_stdout_offset
            ),
            (4, 5, Some(72)),
        );
        let log = q.build_log(f.project.id, b.id, 4, 100).unwrap().unwrap();
        assert_eq!(log.chunks.len(), 1);
        assert_eq!(log.chunks[0].bytes, progress);
    });
}
