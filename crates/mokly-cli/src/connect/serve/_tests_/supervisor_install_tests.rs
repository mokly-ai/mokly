//! Finish the install while serve runs or while a crash retry waits.

use std::path::{Path, PathBuf};
use std::pin::pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::task::Poll;

use async_trait::async_trait;
use futures_util::poll;
use mokly_link::wire::CliVersion;
use tokio::sync::watch;
use tokio_util::sync::CancellationToken;

use crate::connect::lines::Reporter;
use crate::connect::serve::launch::ServeEvent;
use crate::connect::serve::select::CliProbe;

use super::supervisor_tests::{
    Capture, FakeLauncher, Observed, Waiting, bundled, checkout, host_origin, plain_reporter,
};
use super::{ServeAddress, Supervisor};

#[tokio::test]
async fn install_reselects_the_cli_and_keeps_serve_when_it_is_unchanged() {
    install_case(None, Some("2.3.4"), false).await;
    install_case(Some("2.3.4"), Some("2.3.4"), false).await;
}

#[tokio::test]
async fn install_restarts_an_exited_serve_without_waiting_for_crash_backoff() {
    install_case(None, Some("2.3.4"), true).await;
}

async fn install_case(before: Option<&'static str>, after: Option<&'static str>, exited: bool) {
    let (finish_install, installed) = watch::channel(false);
    let probe = InstallProbe {
        before,
        after,
        installed,
        selections: AtomicUsize::new(0),
    };
    let launcher = FakeLauncher::default();
    let pause = Waiting::new();
    let address = ServeAddress::default();
    let output = Arc::new(Capture::default());
    let reporter = plain_reporter(output.clone());
    let supervisor = Supervisor {
        launcher: &launcher,
        probe: &probe,
        bundled: &bundled(),
        pause: &pause,
        checkout: &checkout(),
        host_origin: &host_origin(),
        publish: &|_| {},
        address: &address,
        reporter: &reporter,
    };
    let stop = CancellationToken::new();
    let mut run = pin!(supervisor.run(&stop));
    let first = "127.0.0.1:43127".parse().unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    launcher.event(ServeEvent::Ready(first));
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(address.get(), Some(first));
    assert_eq!(probe.selections.load(Ordering::SeqCst), 1);
    if exited {
        launcher.event(ServeEvent::Exited);
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert!(address.get().is_none());
        assert_eq!(pause.durations.lock().unwrap().len(), 1);
    }

    finish_install.send(true).unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert_eq!(probe.selections.load(Ordering::SeqCst), 2);
    let restarts = before != after;
    assert_eq!(
        launcher.terminated.load(Ordering::SeqCst),
        usize::from(restarts && !exited)
    );
    if restarts {
        assert!(address.get().is_none());
        let second = "127.0.0.1:43128".parse().unwrap();
        launcher.event(ServeEvent::Ready(second));
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(address.get(), Some(second));
        assert_eq!(
            *output.0.lock().unwrap(),
            [
                Observed::Stdout("Mokly connect serve: bundled 1.2.3\n".into()),
                Observed::Stdout("Mokly connect serve: checkout 2.3.4\n".into()),
            ]
        );
    } else {
        assert_eq!(address.get(), Some(first));
        assert_eq!(output.0.lock().unwrap().len(), 1);
    }
    stop.cancel();
    assert_eq!(poll!(&mut run), Poll::Ready(()));
}

struct InstallProbe {
    before: Option<&'static str>,
    after: Option<&'static str>,
    installed: watch::Receiver<bool>,
    selections: AtomicUsize,
}

impl InstallProbe {
    fn version(&self) -> Option<&str> {
        if *self.installed.borrow() {
            self.after
        } else {
            self.before
        }
    }
}

#[async_trait]
impl CliProbe for InstallProbe {
    fn candidate(&self, directory: &Path, _: &Path) -> Option<PathBuf> {
        self.selections.fetch_add(1, Ordering::SeqCst);
        self.version()
            .map(|_| directory.join("node_modules/.bin/mokly"))
    }

    async fn compatible(&self, _: &Path, _: &Path, _: Arc<Reporter>) -> Option<CliVersion> {
        self.version()
            .map(|version| CliVersion::new(version).unwrap())
    }

    async fn install_finished(&self) {
        self.installed.clone().wait_for(|done| *done).await.unwrap();
    }
}
