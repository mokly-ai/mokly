//! Stop publish before credential rotation and preserve a sent refresh's outcome.

#[path = "../process_support/full_pipe.rs"]
mod full_pipe;

use std::process::{Output, Stdio};
use std::sync::Arc;
use std::time::Duration;

use rustix::fs::inotify::{self, CreateFlags, WatchFlags};
use rustix::io::Errno;
use rustix::process::{Pid, Signal, kill_process};
use tokio::io::AsyncReadExt;
use tokio::io::unix::AsyncFd;
use tokio::net::unix::pipe;
use tokio::process::{Child, Command};
use tokio::time::{sleep, timeout};

use super::fixture::{Fixture, assert_failure};
use super::server::{Pause, Receiver, Route};
use full_pipe::full_pipe;

const GUARD: Duration = Duration::from_secs(15);
/// The wait between two looks for the reader of a FIFO.
const READY_INTERVAL: Duration = Duration::from_millis(10);
/// The wait after each signal of a series.
const SIGNAL_INTERVAL: Duration = Duration::from_millis(300);
/// A series of this length passes the second in which signals are copies of the first.
const LATER_SIGNALS: usize = 7;

#[tokio::test]
async fn stop_aborts_discovery_before_refresh() {
    let fixture = Fixture::new();
    let pause = Arc::new(Pause::new());
    let receiver = Receiver::start(Route {
        discovery_pause: Some(pause.clone()),
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let child = start(fixture.publish(&receiver.origin));
    reached(&pause).await;
    stop(&child);
    assert_cancelled(&output(child).await);
    assert_eq!(fixture.saved_refresh(&receiver.origin), "old-refresh");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 1);
    requests[0].assert_discovery();
}

#[tokio::test]
async fn discovery_and_stop_do_not_wait_for_the_store_lock() {
    let fixture = Fixture::new();
    let pause = Arc::new(Pause::new());
    let receiver = Receiver::start(Route {
        discovery_pause: Some(pause.clone()),
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let lock = fixture.lock_store();
    let opened = inotify::init(CreateFlags::NONBLOCK | CreateFlags::CLOEXEC).unwrap();
    inotify::add_watch(&opened, fixture.store_lock_path(), WatchFlags::OPEN).unwrap();
    // SAFETY: AsyncFd owns the descriptor and its number stays valid until drop.
    let opened = unsafe { AsyncFd::register(opened) }.unwrap();
    let child = start(fixture.publish(&receiver.origin));
    reached(&pause).await;
    pause.release();
    let _ready = timeout(GUARD, opened.readable())
        .await
        .expect("publish must attempt the lock after discovery")
        .unwrap();
    stop(&child);
    assert_cancelled(&output(child).await);
    lock.unlock().unwrap();
    assert_eq!(fixture.saved_refresh(&receiver.origin), "old-refresh");
    assert_eq!(receiver.requests().len(), 1);
}

#[tokio::test]
async fn stop_after_refresh_is_sent_preserves_the_result() {
    for (refused, code, detail, saved_refresh) in [
        (
            true,
            "login-failed",
            "Login refresh failed (invalid_grant).",
            "old-refresh",
        ),
        (
            false,
            "upload-failed",
            "Publication was cancelled.",
            "new-refresh",
        ),
    ] {
        let fixture = Fixture::new();
        let pause = Arc::new(Pause::new());
        let receiver = Receiver::start(Route {
            refresh_pause: Some(pause.clone()),
            refuse_refresh: refused,
            ..Route::default()
        })
        .await;
        fixture.store_login(&receiver.origin);
        let child = start(fixture.publish(&receiver.origin));
        reached(&pause).await;
        stop(&child);
        pause.release();
        let result = output(child).await;
        assert_failure(&result, code);
        assert!(String::from_utf8_lossy(&result.stderr).contains(detail));
        assert_eq!(fixture.saved_refresh(&receiver.origin), saved_refresh);
        let requests = receiver.requests();
        assert_eq!(requests.len(), 2);
        requests[1].assert_refresh("old-refresh");
    }
}

#[tokio::test]
async fn a_later_stop_ends_a_publish_that_does_not_obey_the_first() {
    let fixture = Fixture::new();
    let store = fixture.block_store();
    let mut child = start(fixture.publish("https://receiver.example"));
    let _writer = timeout(GUARD, async {
        loop {
            match pipe::OpenOptions::new().open_sender(&store) {
                Ok(writer) => break writer,
                Err(error) => assert_eq!(error.raw_os_error(), Some(Errno::NXIO.raw_os_error())),
            }
            assert!(child.try_wait().unwrap().is_none(), "publish must not end");
            sleep(READY_INTERVAL).await;
        }
    })
    .await
    .expect("publish must read the login store");
    timeout(GUARD, async {
        while child.try_wait().unwrap().is_none() {
            stop(&child);
            sleep(SIGNAL_INTERVAL).await;
        }
    })
    .await
    .expect("a stop signal after the first second must end publish");
    let output = output(child).await;
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(String::from_utf8_lossy(&output.stderr), "");
}

/// The full error output blocks the report of a normal cancellation, so only the
/// forced exit can end publish.
#[tokio::test]
async fn a_later_stop_waits_until_a_sent_refresh_is_saved() {
    for (settled, saved_refresh) in [(0, "new-refresh"), (1, "retry-refresh")] {
        let fixture = Fixture::new();
        let pause = Arc::new(Pause::new());
        let receiver = Receiver::start(Route {
            refresh_pause: Some(pause.clone()),
            refuse_plan_with: vec!["Bearer new-access"],
            ..Route::default()
        })
        .await;
        fixture.store_login(&receiver.origin);
        let (_unread, errors) = full_pipe();
        let mut child = fixture
            .publish(&format!("{}/plan/docs", receiver.origin))
            .stdout(Stdio::null())
            .stderr(errors)
            .spawn()
            .unwrap();
        for _ in 0..settled {
            reached(&pause).await;
            pause.release();
        }
        reached(&pause).await;
        stop_past_the_first_second(&mut child).await;
        pause.release();
        let status = timeout(GUARD, child.wait())
            .await
            .expect("the later stop must end publish after the save")
            .unwrap();
        assert_eq!(status.code(), Some(1));
        assert_eq!(fixture.saved_refresh(&receiver.origin), saved_refresh);
    }
}

/// The full error output holds the report until the test reads it.
#[tokio::test]
async fn a_later_stop_keeps_the_report_of_a_failed_refresh() {
    let fixture = Fixture::new();
    let pause = Arc::new(Pause::new());
    let receiver = Receiver::start(Route {
        refresh_pause: Some(pause.clone()),
        refuse_refresh: true,
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let (unread, errors) = full_pipe();
    let mut child = fixture
        .publish(&receiver.origin)
        .stdout(Stdio::null())
        .stderr(errors)
        .spawn()
        .unwrap();
    reached(&pause).await;
    stop_past_the_first_second(&mut child).await;
    pause.release();
    sleep(SIGNAL_INTERVAL).await;
    assert!(
        child.try_wait().unwrap().is_none(),
        "publish must report the failed refresh before it ends"
    );
    let mut unread = pipe::Receiver::from_owned_fd(unread.into()).unwrap();
    let mut report = String::new();
    timeout(GUARD, unread.read_to_string(&mut report))
        .await
        .expect("publish must close its error output")
        .unwrap();
    assert!(report.contains("[mokly/login-failed] Login refresh failed (invalid_grant)."));
    let status = timeout(GUARD, child.wait())
        .await
        .expect("the later stop must end publish after the report")
        .unwrap();
    assert_eq!(status.code(), Some(1));
    assert_eq!(fixture.saved_refresh(&receiver.origin), "old-refresh");
}

/// Send stop signals to a publish that must not end, until the last one forces the exit.
async fn stop_past_the_first_second(child: &mut Child) {
    for _ in 0..LATER_SIGNALS {
        stop(child);
        sleep(SIGNAL_INTERVAL).await;
    }
    assert!(
        child.try_wait().unwrap().is_none(),
        "publish must wait for the refresh that it sent"
    );
}

async fn reached(pause: &Pause) {
    timeout(GUARD, pause.reached())
        .await
        .expect("the OAuth request must arrive while the test holds the gate");
}

fn start(mut command: Command) -> Child {
    command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap()
}

fn stop(child: &Child) {
    let pid = Pid::from_raw(i32::try_from(child.id().unwrap()).unwrap()).unwrap();
    kill_process(pid, Signal::INT).unwrap();
}

async fn output(child: Child) -> Output {
    timeout(GUARD, child.wait_with_output())
        .await
        .expect("publish must stop while the paused operation is still held")
        .unwrap()
}

fn assert_cancelled(output: &Output) {
    assert_failure(output, "upload-failed");
    assert_eq!(
        String::from_utf8_lossy(&output.stderr),
        "[mokly/upload-failed] Publication was cancelled. Run mokly publish again when you are ready.\n"
    );
    assert!(output.stdout.is_empty());
}
