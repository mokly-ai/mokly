//! Stop publish before credential rotation and preserve a sent refresh's outcome.

use std::fs::OpenOptions;
use std::process::{Output, Stdio};
use std::sync::Arc;
use std::time::Duration;

use rustix::fs::inotify::{self, CreateFlags, WatchFlags};
use rustix::process::{Pid, Signal, kill_process};
use tokio::io::unix::AsyncFd;
use tokio::process::{Child, Command};
use tokio::task::spawn_blocking;
use tokio::time::{sleep, timeout};

use super::fixture::{Fixture, assert_failure};
use super::server::{Pause, Receiver, Route};

const GUARD: Duration = Duration::from_secs(15);
/// The wait after each signal of a series.
const SIGNAL_INTERVAL: Duration = Duration::from_millis(300);
/// A series of this length passes the second in which signals are copies of the first.
const LATER_SIGNALS: usize = 5;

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
    let _writer = timeout(
        GUARD,
        spawn_blocking(move || OpenOptions::new().write(true).open(store)),
    )
    .await
    .expect("publish must open the login store")
    .unwrap()
    .unwrap();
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
        let plan = format!("{}/plan/docs", receiver.origin);
        let mut child = start(fixture.publish(&plan));
        for _ in 0..settled {
            reached(&pause).await;
            pause.release();
        }
        reached(&pause).await;
        for _ in 0..LATER_SIGNALS {
            stop(&child);
            sleep(SIGNAL_INTERVAL).await;
        }
        assert!(
            child.try_wait().unwrap().is_none(),
            "publish must wait for the refresh that it sent"
        );
        pause.release();
        assert_eq!(output(child).await.status.code(), Some(1));
        assert_eq!(fixture.saved_refresh(&receiver.origin), saved_refresh);
    }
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
