//! Monotonic time bounds new connect batches and retries of a batch.

#![allow(clippy::unwrap_used)]

use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::connect_retention::ConnectRetentionMock;
use mkc_store_interface::store::{StoreMock, Transaction};
use unimock::{MockFn, Unimock, matching};

use super::tests::{now, service};
use super::{ConnectPruner, PruneReport};

fn runtime(elapsed: Arc<AtomicU64>) -> Unimock {
    Unimock::new((
        RuntimeMock::now.some_call(matching!()).returns(now()),
        RuntimeMock::monotonic
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                Duration::from_secs(123) + Duration::from_millis(elapsed.load(Ordering::SeqCst))
            })),
    ))
}

#[test]
fn budget_stops_new_batches_and_keeps_the_committed_count() {
    let elapsed = Arc::new(AtomicU64::new(0));
    let timeouts = Arc::new(Mutex::new(Vec::new()));
    let queries = Unimock::new(
        ConnectRetentionMock::prune_connect_codes
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let timeouts = timeouts.clone();
                move |_, _, batch| {
                    timeouts.lock().unwrap().push(batch.timeout);
                    Ok(1_000)
                }
            })),
    );
    let transactions = Arc::new(AtomicUsize::new(0));
    let store = Unimock::new(
        StoreMock::transaction
            .each_call(matching!(_))
            .answers_arc(Arc::new({
                let elapsed = elapsed.clone();
                let transactions = transactions.clone();
                move |_, work: &mut dyn Transaction| {
                    let index = transactions.fetch_add(1, Ordering::SeqCst);
                    if index == 0 {
                        elapsed.store(29_999, Ordering::SeqCst);
                    }
                    work.run(&mut queries.clone())?;
                    elapsed.store(30_000, Ordering::SeqCst);
                    Ok(())
                }
            })),
    );

    let report = service(store, runtime(elapsed)).prune().unwrap();

    assert_eq!(transactions.load(Ordering::SeqCst), 1);
    assert_eq!(*timeouts.lock().unwrap(), [Duration::from_millis(1)]);
    assert_eq!(
        report,
        PruneReport {
            codes: 1_000,
            links: 0,
            replicas: 0
        }
    );
}

#[test]
fn budget_on_retry_stops_deletes_and_drops_rolled_back_counts() {
    let elapsed = Arc::new(AtomicU64::new(0));
    let timeouts = Arc::new(Mutex::new(Vec::new()));
    let queries = Unimock::new((
        ConnectRetentionMock::prune_connect_codes
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let timeouts = timeouts.clone();
                move |_, _, batch| {
                    timeouts.lock().unwrap().push(batch.timeout);
                    Ok(7)
                }
            })),
        ConnectRetentionMock::prune_connect_links
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let timeouts = timeouts.clone();
                move |_, _, batch| {
                    timeouts.lock().unwrap().push(batch.timeout);
                    Ok(5)
                }
            })),
    ));
    let transactions = Arc::new(AtomicUsize::new(0));
    let store = Unimock::new(
        StoreMock::transaction
            .each_call(matching!(_))
            .answers_arc(Arc::new({
                let elapsed = elapsed.clone();
                let transactions = transactions.clone();
                move |_, work: &mut dyn Transaction| {
                    let index = transactions.fetch_add(1, Ordering::SeqCst);
                    work.run(&mut queries.clone())?;
                    if index == 1 {
                        elapsed.store(29_999, Ordering::SeqCst);
                        work.run(&mut queries.clone())?;
                        elapsed.store(30_000, Ordering::SeqCst);
                        work.run(&mut queries.clone())?;
                    }
                    Ok(())
                }
            })),
    );

    let report = service(store, runtime(elapsed)).prune().unwrap();

    assert_eq!(transactions.load(Ordering::SeqCst), 2);
    assert_eq!(
        report,
        PruneReport {
            codes: 7,
            links: 0,
            replicas: 0
        }
    );
    assert_eq!(
        *timeouts.lock().unwrap(),
        [
            Duration::from_secs(5),
            Duration::from_secs(5),
            Duration::from_millis(1),
        ]
    );
}
