//! Drive serve crashes and ready time through a fake process.

use std::io;
use std::path::PathBuf;
use std::pin::pin;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState};
use mokly_model::host_origin::HostOrigin;
use tokio::time::advance;
use tokio_util::sync::CancellationToken;
use unimock::{MockFn, Unimock, matching};

use crate::connect::checkout::{BranchValue, LocalCheckout};
use crate::connect::lines::{Output, Reporter};
use crate::connect::serve::launch::{LaunchError, ServeEvent, ServeLauncherMock};
use crate::connect::serve::select::{CliProbeMock, SelectedCli};
use crate::connect::session::serve_state;
use crate::output::{Mode, Style};
use crate::redaction::Redactor;

use super::{ServeAddress, Supervisor};

#[path = "supervisor_fixture.rs"]
mod supervisor_fixture;

use self::supervisor_fixture::{Capture, FakeLauncher, Observed, Waiting};

#[tokio::test(start_paused = true)]
async fn connect_supervisor_caps_crash_delays_and_resets_after_healthy_ready_time() {
    let launcher = FakeLauncher::default();
    let probe = no_checkout_cli();
    let pause = Waiting::new();
    let output = Arc::new(Capture::default());
    let reporter = plain_reporter(output.clone());
    let address = ServeAddress::default();
    let supervisor = Supervisor {
        launcher: &launcher,
        probe: &probe,
        bundled: &bundled(),
        pause: &pause,
        checkout: &checkout(),
        host_origin: &host_origin(),
        publish: &|_| {},
        launched: &|cli| reporter.lines().serve(cli.source, &cli.version),
        restart: None,
        address: &address,
        reporter: &reporter,
    };
    let stop = CancellationToken::new();
    let mut run = pin!(supervisor.run(&stop));
    let loopback = "127.0.0.1:43127".parse().unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    for (seconds_ready, expected_wait) in [
        (0, 1),
        (0, 2),
        (0, 4),
        (0, 8),
        (0, 16),
        (0, 30),
        (59, 30),
        (60, 1),
    ] {
        launcher.event(ServeEvent::Ready(loopback));
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(address.get(), Some(loopback));
        advance(Duration::from_secs(seconds_ready)).await;
        launcher.event(ServeEvent::Exited {
            success: false,
            error: None,
        });
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(address.get(), None);
        assert_eq!(
            pause.durations.lock().unwrap().pop(),
            Some(Duration::from_secs(expected_wait))
        );
        pause.release.add_permits(1);
        assert_eq!(poll!(&mut run), Poll::Pending);
    }
    stop.cancel();
    assert_eq!(poll!(&mut run), Poll::Ready(()));
    assert_eq!(launcher.terminated.load(Ordering::SeqCst), 1);
    assert_eq!(
        *output.0.lock().unwrap(),
        vec![Observed::Stdout("Mokly connect serve: bundled 1.2.3\n".into()); 9]
    );
}

#[tokio::test]
async fn connect_supervisor_warns_before_publishing_failed_serve_retry() {
    let launcher = Unimock::new(
        ServeLauncherMock::start
            .each_call(matching!((_, _, origin, _) if origin.as_str() == "https://host.example"))
            .answers(&|_, _, _, _, _| {
                Err(LaunchError::Spawn(io::Error::from_raw_os_error(
                    libc::ENOENT,
                )))
            }),
    );
    let pause = Waiting::new();
    let output = Arc::new(Capture::default());
    let reporter = plain_reporter(output.clone());
    let supervisor = Supervisor {
        launcher: &launcher,
        probe: &no_checkout_cli(),
        bundled: &bundled(),
        pause: &pause,
        checkout: &checkout(),
        host_origin: &host_origin(),
        publish: &|state| {
            output
                .0
                .lock()
                .unwrap()
                .push(Observed::Status(serve_state(state)));
        },
        launched: &|cli| reporter.lines().serve(cli.source, &cli.version),
        restart: None,
        address: &ServeAddress::default(),
        reporter: &reporter,
    };
    let stop = CancellationToken::new();
    let mut run = pin!(supervisor.run(&stop));
    for (seconds, warning) in [
        (
            1,
            "! Serve could not start: No such file or directory (os error 2). Retrying in 1 s.\n",
        ),
        (
            2,
            "! Serve could not start: No such file or directory (os error 2). Retrying in 2 s.\n",
        ),
    ] {
        if seconds == 2 {
            pause.release.add_permits(1);
        }
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(
            std::mem::take(&mut *output.0.lock().unwrap()),
            [
                Observed::Status(ServeState::Starting),
                Observed::Stderr(warning.into()),
                Observed::Status(ServeState::Stopped {
                    retry_in_seconds: seconds
                }),
            ]
        );
        assert_eq!(
            pause.durations.lock().unwrap().pop(),
            Some(Duration::from_secs(seconds))
        );
    }
    stop.cancel();
    assert_eq!(poll!(&mut run), Poll::Ready(()));
}

fn host_origin() -> HostOrigin {
    "https://host.example".parse().unwrap()
}

fn no_checkout_cli() -> Unimock {
    Unimock::new(
        CliProbeMock::candidate
            .each_call(matching!(_, _))
            .returns(None::<PathBuf>),
    )
}

fn plain_reporter(output: Arc<dyn Output>) -> Arc<Reporter> {
    Arc::new(Reporter::new(
        output,
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default(),
    ))
}

fn bundled() -> SelectedCli {
    SelectedCli {
        executable: "/binary/mokly".into(),
        source: ServeSource::Bundled,
        version: CliVersion::new("1.2.3").unwrap(),
    }
}

fn checkout() -> LocalCheckout {
    LocalCheckout {
        root: "/site".into(),
        config: "/site/mokly.config.json".into(),
        branch: BranchValue::Detached,
        head_file: "/site/.git/HEAD".into(),
        head_contents: None,
    }
}
