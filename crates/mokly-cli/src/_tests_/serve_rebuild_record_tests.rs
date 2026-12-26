//! The rebuild loop writes each transition to the rebuild record. A rebuild that ends
//! while changes or requests wait hands over to the next rebuild in the same write.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_cli::grammar::Common;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::publication::{PublicationWriterMock, PublicationsMock};
use mokly_server::rebuilds::{RebuildResult, RebuildsMock};
use mokly_server::shutdown::FixedLifecycle;
use mokly_watch::event::{Action, Event, Kind};
use tokio::sync::{Notify, mpsc};
use unimock::{MockFn, Unimock, matching};

use crate::serve_candidates::ManualCandidates;
use crate::serve_rebuild::{ManualRebuilds, RebuildReporterMock, RebuildRequests, ServeActions};
use crate::serve_state::ServeStateFactoryMock;
use crate::serve_watch::{CandidateWatch, WatchInputsMock, WatchWait};
use crate::warning_support::{Scripted, catalogue, invalid, plan, record};

use super::serve_rebuild_tests::{initial, warning_scopes};

fn diagnostic() -> BuildDiagnostic {
    BuildDiagnostic {
        code: "build-invalid".into(),
        text: "[mokly/build-invalid] [mokly/html-element] unknown element ui-missing".into(),
    }
}

fn change(name: &str) -> Event {
    Event {
        path: format!("/repo/specs/{name}").into(),
        kind: Kind::File,
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn each_rebuild_is_recorded_and_queued_work_follows_without_an_idle_record() {
    let ended = Arc::new(Notify::new());
    let rebuilds = Unimock::new((
        RebuildsMock::waiting.next_call(matching!()).returns(()),
        RebuildsMock::running.next_call(matching!()).returns(()),
        RebuildsMock::finished
            .next_call(matching!(RebuildResult::Succeeded, true))
            .returns(()),
        RebuildsMock::waiting.next_call(matching!()).returns(()),
        RebuildsMock::running.next_call(matching!()).returns(()),
        RebuildsMock::finished
            .next_call(
                matching!((RebuildResult::Failed(errors), true) if *errors == [diagnostic()]),
            )
            .returns(()),
        RebuildsMock::waiting.next_call(matching!()).returns(()),
        RebuildsMock::running.next_call(matching!()).returns(()),
        RebuildsMock::finished
            .next_call(matching!(RebuildResult::Succeeded, false))
            .answers_arc(Arc::new({
                let ended = ended.clone();
                move |_, _, _| ended.notify_one()
            })),
    ));
    let (requests, receiver) = mpsc::channel(1);
    let accepts = Arc::new(Mutex::new(VecDeque::from([true, true, false, false])));
    let wakes = Arc::new(AtomicUsize::new(0));
    let mut watched_plan = plan();
    watched_plan.debounce = Duration::ZERO;
    let watch = Unimock::new((
        WatchInputsMock::changed
            .each_call(matching!())
            .answers_arc(Arc::new({
                let wakes = wakes.clone();
                move |_| -> WatchWait {
                    if wakes.fetch_add(1, Ordering::SeqCst) == 0 {
                        Box::pin(async {})
                    } else {
                        Box::pin(std::future::pending())
                    }
                }
            })),
        WatchInputsMock::drain
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let accepts = accepts.clone();
                move |_, batch, _| {
                    let accepted = accepts.lock().unwrap().pop_front().unwrap();
                    if accepted {
                        batch.insert(change("home.screen.html"), Action::Rebuild);
                    }
                    accepted
                }
            })),
        WatchInputsMock::plan
            .each_call(matching!())
            .returns(watched_plan),
        WatchInputsMock::begin.each_call(matching!()).returns(()),
        WatchInputsMock::candidate
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(CandidateWatch {
                    observer: Arc::new(Unimock::new(())),
                    recheck: false,
                    record: record(),
                })
            }),
        WatchInputsMock::adopt
            .each_call(matching!(_, _))
            .returns(()),
        WatchInputsMock::failed
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _, _| requests.try_send(()).unwrap())),
    ));
    let current = Arc::new(Mutex::new(initial()));
    let mock = Unimock::new((
        PublicationsMock::current
            .each_call(matching!())
            .answers_arc(Arc::new({
                let current = current.clone();
                move |_| current.lock().unwrap().clone()
            })),
        ServeStateFactoryMock::replace
            .each_call(matching!(_, _, _, _))
            .answers(&|_, _, revision, previous, _| Ok(previous.at_revision(revision))),
        PublicationWriterMock::replace
            .each_call(matching!(_))
            .answers_arc(Arc::new({
                let current = current.clone();
                move |_, next| {
                    *current.lock().unwrap() = next;
                    true
                }
            })),
        RebuildReporterMock::watched
            .each_call(matching!(_, _, _, _))
            .returns(()),
        RebuildReporterMock::watched_catalogue_failure
            .each_call(matching!(_, _, _, _))
            .returns(()),
        RebuildReporterMock::catalogue_diagnostics
            .each_call(matching!(_))
            .returns(vec![diagnostic()]),
    ));
    let script = Scripted::new(vec![
        Ok(catalogue(vec![])),
        Err(invalid(vec![])),
        Ok(catalogue(vec![])),
    ]);
    let (warnings, _terminal) = warning_scopes();
    let action = ManualRebuilds {
        activity: None,
        warnings,
        watching: Some(Arc::new(watch.clone())),
        candidates: Arc::new(ManualCandidates::new(Arc::new(FixedLifecycle))),
        preparation: script.preparation.clone(),
        states: Arc::new(mock.clone()),
        publications: Arc::new(mock.clone()),
        writer: Arc::new(mock.clone()),
        reporter: Arc::new(mock.clone()),
        rebuilds: Arc::new(rebuilds.clone()),
        cwd: "/repo".into(),
        options: Common::default(),
    };
    let serving = Box::pin(async move {
        ended.notified().await;
        Ok(())
    });
    tokio::time::timeout(Duration::from_secs(15), action.run(serving, receiver))
        .await
        .unwrap()
        .unwrap();
    assert!(accepts.lock().unwrap().is_empty());
    assert_eq!(current.lock().unwrap().index.revision, 3);
}

#[test]
fn a_request_counts_in_the_record_before_the_loop_can_take_it() {
    let (sender, receiver) = mpsc::channel(1);
    let receiver = Arc::new(Mutex::new(receiver));
    let queue = receiver.clone();
    let rebuilds = Unimock::new(RebuildsMock::requested.next_call(matching!()).answers_arc(
        Arc::new(move |_| {
            let queued = queue
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .try_recv();
            assert!(queued.is_err(), "the loop can take the request first");
        }),
    ));

    RebuildRequests::new(sender, Arc::new(rebuilds)).request();

    let queued = receiver
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .try_recv();
    assert_eq!(queued, Ok(()), "the request is queued after it counts");
}
