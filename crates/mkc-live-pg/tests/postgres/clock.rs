//! Let tests advance Tokio time while real Postgres I/O is in flight.

use std::sync::mpsc;

use tokio::sync::oneshot;

/// Tokio suspends automatic time advances while a blocking task is active.
/// The returned sender keeps that task alive until the test drops the sender.
pub(super) async fn hold_clock() -> mpsc::Sender<()> {
    let (release, hold) = mpsc::channel();
    let (ready, held) = oneshot::channel();
    tokio::task::spawn_blocking(move || {
        let _ = ready.send(());
        let _ = hold.recv();
    });
    held.await.unwrap();
    release
}
