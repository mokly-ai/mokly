//! The end of a publication while a file read of an earlier round still runs.

use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use tokio::runtime;
use tokio::sync::oneshot;

use super::finish;

#[test]
fn a_finished_command_does_not_wait_for_a_read_that_still_runs() {
    let runtime = runtime::Builder::new_multi_thread().build().unwrap();
    let (release, held) = mpsc::channel::<()>();
    let (started, reading) = oneshot::channel();
    let (ended, result) = mpsc::channel();
    let publication = thread::spawn(move || {
        let value = finish(runtime, async {
            tokio::task::spawn_blocking(move || {
                started.send(()).unwrap();
                let _ = held.recv();
            });
            reading.await.unwrap();
            "published"
        });
        ended.send(value).unwrap();
    });
    let value = result.recv_timeout(Duration::from_secs(15));
    drop(release);
    publication.join().unwrap();
    assert_eq!(value, Ok("published"));
}
