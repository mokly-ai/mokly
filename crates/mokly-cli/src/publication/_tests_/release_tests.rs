//! Cleanup after a publication waits for the reads that an ended upload round left.

use std::future::{pending, ready};
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_publish::accounting::Receipt;
use mokly_publish::checkout::CheckoutMock;
use mokly_publish::completion::{Completion, Outcome};
use mokly_publish::runtime::{ClockMock, Timer};
use tokio::sync::oneshot;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::publication::build::{DirectoriesMock, Installed, StaticOutputMock};
use crate::publication::command::{BuildReporterMock, Publish, UploadMock};
use crate::publication::error::{DirectoryFailure, Error};

use super::command_tests::{command, inspection, options};
use super::support::{active, prepared, publication, settings};

/// A complete publication whose installed output `released` still holds.
fn published(released: oneshot::Receiver<()>) -> impl Clause {
    let released = Mutex::new(Some(released));
    (
        CheckoutMock::inspect
            .each_call(matching!(_, _, _))
            .answers(&|_, _, _, _| Ok(inspection())),
        CheckoutMock::publication
            .some_call(matching!(_, _, _, _, _))
            .returns(Ok(publication())),
        DirectoriesMock::create
            .some_call(matching!(_))
            .returns(Ok(PathBuf::from("/private/publish"))),
        BuildReporterMock::build_directory
            .some_call(matching!(_))
            .returns(()),
        StaticOutputMock::build
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, _| {
                Ok(Installed {
                    prepared: prepared(false),
                    released: released.lock().unwrap().take().unwrap(),
                })
            })),
        UploadMock::publish
            .some_call(matching!(_, _, _))
            .returns(Ok(receipt())),
    )
}

fn receipt() -> Receipt {
    Receipt {
        completion: Completion {
            outcome: Outcome::Published,
            viewer_url: None,
        },
        uploaded: 1,
        unchanged: 0,
    }
}

#[tokio::test]
async fn cleanup_waits_for_the_last_read_of_the_installed_output() {
    let (read, released) = oneshot::channel::<()>();
    let events = Arc::new(Mutex::new(Vec::new()));
    let removed = Arc::clone(&events);
    let command: &dyn Publish = &command(Arc::new(Unimock::new((
        published(released),
        ClockMock::sleep
            .some_call(matching!(Timer::Release, _))
            .answers(&|_, _, _| Box::pin(pending())),
        DirectoriesMock::remove
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                removed.lock().unwrap().push("removed");
                Ok(())
            })),
    ))));
    let (options, settings, cancellation) = (options(), settings(1), active());
    let mut run = pin!(command.run(&options, &settings, &cancellation));
    tokio::select! {
        biased;
        result = &mut run => panic!("cleanup did not wait: {result:?}"),
        () = ready(()) => events.lock().unwrap().push("waiting"),
    }
    events.lock().unwrap().push("released");
    drop(read);
    assert_eq!(run.await.unwrap(), receipt());
    assert_eq!(*events.lock().unwrap(), ["waiting", "released", "removed"]);
}

#[tokio::test]
async fn a_read_that_outlasts_the_limit_gives_the_retained_directory_warning() {
    let (_read, released) = oneshot::channel::<()>();
    let command: &dyn Publish = &command(Arc::new(Unimock::new((
        published(released),
        ClockMock::sleep
            .some_call(matching!((timer, limit)
                if *timer == Timer::Release && *limit == Duration::from_secs(10)))
            .answers(&|_, _, _| Box::pin(ready(()))),
        DirectoriesMock::remove
            .some_call(matching!(_))
            .returns(Err(Error::Directory {
                temporary_root: "/private/publish".into(),
                reason: DirectoryFailure::Unavailable {
                    source: std::io::ErrorKind::PermissionDenied.into(),
                },
            })),
        BuildReporterMock::retained_directory
            .some_call(matching!((path) if *path == Path::new("/private/publish")))
            .returns(()),
    ))));
    assert_eq!(
        command
            .run(&options(), &settings(1), &active())
            .await
            .unwrap(),
        receipt()
    );
}
