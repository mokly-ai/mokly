//! One cutoff, round-robin batches and error propagation for connect retention.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::connect_retention::ConnectRetentionMock;
use mkc_store_interface::error;
use mkc_store_interface::store::{Decision, StoreMock, Transaction};
use unimock::{MockFn, Unimock, matching};

use crate::error::ApiError;

use super::{ConnectPrune, ConnectPruner, PruneReport};

pub(super) fn now() -> DateTime<Utc> {
    "2026-12-04T12:00:00Z".parse().unwrap()
}

pub(super) fn service(store: Unimock, runtime: Unimock) -> ConnectPrune {
    ConnectPrune {
        store: Arc::new(store),
        runtime: Arc::new(runtime),
        retention: Duration::from_secs(604_800),
    }
}

#[test]
fn shares_one_cutoff_and_takes_turns_until_each_kind_returns_a_short_batch() {
    let clock_reads = Arc::new(AtomicUsize::new(0));
    let runtime = Unimock::new((
        RuntimeMock::now
            .each_call(matching!())
            .answers_arc(Arc::new({
                let clock_reads = clock_reads.clone();
                move |_| {
                    clock_reads.fetch_add(1, Ordering::SeqCst);
                    now()
                }
            })),
        RuntimeMock::monotonic
            .each_call(matching!())
            .returns(Duration::ZERO),
    ));
    let calls = Arc::new(Mutex::new(Vec::new()));
    let queries = Unimock::new((
        ConnectRetentionMock::prune_connect_codes
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let calls = calls.clone();
                move |_, before, batch| {
                    let mut calls = calls.lock().unwrap();
                    let first = calls.is_empty();
                    calls.push(("codes", before, batch.limit));
                    Ok(if first { 1_000 } else { 2 })
                }
            })),
        ConnectRetentionMock::prune_connect_links
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let calls = calls.clone();
                move |_, before, batch| {
                    calls.lock().unwrap().push(("links", before, batch.limit));
                    Ok(3)
                }
            })),
        ConnectRetentionMock::prune_connect_replicas
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let calls = calls.clone();
                move |_, before, batch| {
                    calls
                        .lock()
                        .unwrap()
                        .push(("replicas", before, batch.limit));
                    Ok(4)
                }
            })),
    ));
    let transactions = Arc::new(AtomicUsize::new(0));
    let store = Unimock::new(
        StoreMock::transaction
            .each_call(matching!(_))
            .answers_arc(Arc::new({
                let transactions = transactions.clone();
                move |_, work: &mut dyn Transaction| {
                    transactions.fetch_add(1, Ordering::SeqCst);
                    assert_eq!(work.run(&mut queries.clone())?, Decision::Commit);
                    Ok(())
                }
            })),
    );

    let report = service(store, runtime).prune().unwrap();

    let before: DateTime<Utc> = "2026-11-27T12:00:00Z".parse().unwrap();
    assert_eq!(
        *calls.lock().unwrap(),
        [
            ("codes", before, 1_000),
            ("links", before, 1_000),
            ("replicas", before, 1_000),
            ("codes", before, 1_000),
        ]
    );
    assert_eq!(clock_reads.load(Ordering::SeqCst), 1);
    assert_eq!(transactions.load(Ordering::SeqCst), 4);
    assert_eq!(
        report,
        PruneReport {
            codes: 1_002,
            links: 3,
            replicas: 4,
        }
    );
}

#[test]
fn fails_the_step_when_a_prune_statement_times_out() {
    let queries = Unimock::new(
        ConnectRetentionMock::prune_connect_codes
            .next_call(matching!(_, _))
            .returns(Err(error::Error::internal(io::Error::new(
                io::ErrorKind::TimedOut,
                "statement timed out",
            )))),
    );
    let store = Unimock::new(
        StoreMock::transaction
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    let runtime = Unimock::new((
        RuntimeMock::now.some_call(matching!()).returns(now()),
        RuntimeMock::monotonic
            .each_call(matching!())
            .returns(Duration::ZERO),
    ));

    let result = service(store, runtime).prune();

    assert!(
        matches!(&result, Err(ApiError::Internal(error)) if error.source_chain().any(|source|
            source.downcast_ref::<io::Error>().is_some_and(|error| error.kind() == io::ErrorKind::TimedOut)
        )),
        "{result:?}"
    );
}
