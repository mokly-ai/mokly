//! Command lease acquisitions and release under the real storage layout.

use std::fs;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::Duration;

use mokly_compare::bundle_cache_types::{Mutation, RawRead, entries_path};
use mokly_compare::render_store::{
    CachedDocuments, DocumentBackend, RenderDisk, SegmentCache, WriteOutcome,
};
use mokly_graph::document_store::ReadOutcome;
use mokly_platform::error::Error;
use mokly_platform::locks::{FileLock, Locks, LocksMock, SystemLocks};
use mokly_sidecar::bundle_outcomes::SkipReason;
use mokly_sidecar::bundle_store::RecordToken;
use unimock::{MockFn, Unimock, matching};

use super::{record, support};

#[test]
fn command_leases_share_one_acquisition_across_reads_and_writes() {
    let temporary = tempfile::tempdir().unwrap();
    let mut cache = support::cache(temporary.path().canonicalize().unwrap().join("cache"));
    let acquisitions = Arc::new(AtomicUsize::new(0));
    let observed = acquisitions.clone();
    cache.locks = Arc::new(Unimock::new((
        LocksMock::try_lock
            .each_call(matching!(_))
            .answers(&|_, path| SystemLocks.try_lock(path)),
        LocksMock::try_lock_shared
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let guard = SystemLocks.try_lock_shared(path)?;
                observed.fetch_add(1, Ordering::Relaxed);
                Ok(guard)
            })),
    )));
    let cache = Arc::new(cache);
    let capacity = 2 * 1024;
    let first = "a".repeat(64);
    let second = format!("aa{}", "b".repeat(62));
    let bytes = [0; 512];
    let original = RenderDisk::new(cache.clone(), capacity);
    assert_eq!(original.replace(&first, &bytes).unwrap(), Mutation::Written);

    let command = RenderDisk::new(cache.clone(), capacity).with_command_leases(cache.clone());
    assert!(matches!(command.read(&first).unwrap(), RawRead::Entry(_)));
    let lock_files = || {
        fs::read_dir(support::namespace(&cache).join("locks"))
            .unwrap()
            .count()
    };
    assert_eq!(lock_files(), 2);
    // The read acquires one entry lock and one command lease.
    assert_eq!(acquisitions.load(Ordering::Relaxed), 2);
    assert_eq!(command.replace(&second, &bytes).unwrap(), Mutation::Written);
    assert_eq!(lock_files(), 2, "both segments share the lease stripe");
    assert_eq!(
        acquisitions.load(Ordering::Relaxed),
        2,
        "the write reuses the read's lease"
    );
    assert!(matches!(command.read(&second).unwrap(), RawRead::Entry(_)));
    assert_eq!(
        acquisitions.load(Ordering::Relaxed),
        3,
        "a read needs only the short entry lock"
    );

    let competing = RenderDisk::new(cache.clone(), capacity);
    assert_eq!(
        competing.entries().unwrap(),
        Some(vec![first.clone(), second.clone()]),
        "both leases protect their segment during eviction"
    );
    command.finish().unwrap();
    assert!(matches!(
        competing.inspect(&first).unwrap(),
        RawRead::Absent
    ));
    assert!(matches!(
        competing.inspect(&second).unwrap(),
        RawRead::Entry(_)
    ));
}

#[test]
fn a_stripe_releases_only_after_its_last_matching_publication_is_rejected() {
    let temporary = tempfile::tempdir().unwrap();
    let cache = Arc::new(support::cache(
        temporary.path().canonicalize().unwrap().join("cache"),
    ));
    let command = RenderDisk::new(cache.clone(), 1024 * 1024).with_command_leases(cache.clone());
    let competing = RenderDisk::new(cache, 1024 * 1024);
    let first = "a".repeat(64);
    let second = format!("aa{}", "b".repeat(62));
    for key in [&first, &second] {
        assert_eq!(command.replace(key, b"segment").unwrap(), Mutation::Written);
    }
    let first_token = command.retained_publication(&first).unwrap();
    let second_token = command.retained_publication(&second).unwrap();
    assert_eq!(
        command
            .invalidate(&second, Some(RecordToken::new([0; 32])))
            .unwrap(),
        Mutation::Skipped(SkipReason::Changed)
    );
    assert_eq!(command.retained_publication(&second), Some(second_token));
    assert_eq!(
        command.invalidate(&first, Some(first_token)).unwrap(),
        Mutation::Skipped(SkipReason::Contended)
    );
    assert_eq!(command.retained_publication(&first), None);
    assert_eq!(
        competing.invalidate(&second, Some(second_token)).unwrap(),
        Mutation::Skipped(SkipReason::Contended)
    );
    assert_eq!(
        command.invalidate(&second, Some(second_token)).unwrap(),
        Mutation::Invalidated
    );
    assert_eq!(
        competing.invalidate(&first, Some(first_token)).unwrap(),
        Mutation::Invalidated
    );
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum PausedLease {
    Acquisition,
    Rejection,
}

struct Pause {
    started: mpsc::Sender<()>,
    released: Mutex<mpsc::Receiver<()>>,
}

impl Pause {
    fn wait(&self) {
        self.started.send(()).unwrap();
        self.released.lock().unwrap().recv().unwrap();
    }
}

struct HeldFile {
    _file: Box<dyn FileLock>,
    pause: Arc<Pause>,
}

impl FileLock for HeldFile {}

impl Drop for HeldFile {
    fn drop(&mut self) {
        self.pause.wait();
    }
}

fn read_during_lease_file_work(operation: PausedLease) {
    let temporary = tempfile::tempdir().unwrap();
    let mut cache = support::cache(temporary.path().canonicalize().unwrap().join("cache"));
    let (started, file_work) = mpsc::channel();
    let (release, released) = mpsc::channel();
    let pause = Arc::new(Pause {
        started,
        released: Mutex::new(released),
    });
    cache.locks = Arc::new(Unimock::new((
        LocksMock::try_lock
            .each_call(matching!(_))
            .answers(&|_, path| SystemLocks.try_lock(path)),
        LocksMock::try_lock_shared
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                if path.file_name().is_none_or(|name| name != "lease-aa.lock") {
                    return SystemLocks.try_lock_shared(path);
                }
                match operation {
                    PausedLease::Acquisition => {
                        pause.wait();
                        SystemLocks.try_lock_shared(path)
                    }
                    PausedLease::Rejection => Ok(Box::new(HeldFile {
                        _file: SystemLocks.try_lock_shared(path)?,
                        pause: pause.clone(),
                    })),
                }
            })),
    )));
    let cache = Arc::new(cache);
    let capacity = 1024 * 1024;
    let slow = "a".repeat(64);
    let ready = "b".repeat(64);
    let command = RenderDisk::new(cache.clone(), capacity).with_command_leases(cache);
    assert_eq!(
        command.replace(&ready, b"ready").unwrap(),
        Mutation::Written
    );
    let ready_token = command.retained_publication(&ready).unwrap();
    if operation == PausedLease::Rejection {
        assert_eq!(command.replace(&slow, b"slow").unwrap(), Mutation::Written);
    }
    let slow_token = command.retained_publication(&slow);
    let (read, settled) = mpsc::channel();
    let (hit, mutation) = thread::scope(|scope| {
        let changing = scope.spawn(|| match operation {
            PausedLease::Acquisition => command.replace(&slow, b"slow"),
            PausedLease::Rejection => command.invalidate(&slow, slow_token),
        });
        file_work.recv().unwrap();
        scope.spawn(|| {
            let result = command.read(&ready).unwrap();
            read.send(matches!(result, RawRead::Entry(entry) if entry.token == ready_token))
                .unwrap();
        });
        let hit = settled.recv_timeout(Duration::from_secs(10));
        release.send(()).unwrap();
        (hit, changing.join().unwrap().unwrap())
    });
    assert_eq!(
        mutation,
        match operation {
            PausedLease::Acquisition => Mutation::Written,
            PausedLease::Rejection => Mutation::Invalidated,
        },
    );
    assert!(hit.expect("the other stripe must settle before lease file work resumes"));
}

#[test]
fn reads_settle_while_another_stripe_opens_its_first_write_lease() {
    read_during_lease_file_work(PausedLease::Acquisition);
}

#[test]
fn reads_settle_while_another_stripe_closes_its_rejected_lease() {
    read_during_lease_file_work(PausedLease::Rejection);
}

#[test]
fn disabling_the_store_releases_all_command_leases_before_finish() {
    let temporary = tempfile::tempdir().unwrap();
    let root = temporary.path().canonicalize().unwrap().join("cache");
    let mut active = support::cache(root.clone());
    let fault = Arc::new(AtomicBool::new(false));
    let inject = fault.clone();
    active.locks = Arc::new(Unimock::new((
        LocksMock::try_lock_shared
            .each_call(matching!(_))
            .answers(&|_, path| SystemLocks.try_lock_shared(path)),
        LocksMock::try_lock
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                if inject.load(Ordering::Relaxed) {
                    return Err(Error::io(std::io::ErrorKind::PermissionDenied.into()));
                }
                SystemLocks.try_lock(path)
            })),
    )));
    let cleanup = Arc::new(support::cache(root));
    let capacity = 1024 * 1024;
    let command =
        Arc::new(RenderDisk::new(Arc::new(active), capacity).with_command_leases(cleanup.clone()));
    let store = CachedDocuments::new(command, "current".into()).for_command();
    let first = record("a");
    let key = first.key.clone();
    assert_eq!(
        support::document::save(&store, &[first]),
        WriteOutcome::Written(1)
    );
    assert_eq!(
        support::document::save(&store, &[record("b")]),
        WriteOutcome::Written(1)
    );

    fault.store(true, Ordering::Relaxed);
    assert!(matches!(
        store.load(&key),
        ReadOutcome::HitWithStoreFault(_)
    ));
    assert!(matches!(store.load(&key), ReadOutcome::Miss));
    let entries = cleanup
        .storage
        .bundle_records(&entries_path(&support::namespace(&cleanup)), capacity)
        .unwrap();
    assert_eq!(entries.len(), 2);
    let competing = RenderDisk::new(cleanup, capacity);
    for entry in entries {
        let token = entry.receipt.unwrap().publication;
        assert_eq!(
            competing.invalidate(&entry.key, Some(token)).unwrap(),
            Mutation::Invalidated
        );
    }
}
