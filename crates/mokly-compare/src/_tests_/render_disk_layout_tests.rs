//! The active render layout opens independently and retires only unlocked legacy entries.

use std::fs;
use std::sync::Arc;

use mokly_git::control::{SystemClock, Token};
use mokly_platform::flush::SystemFlush;
use mokly_platform::locks::SystemLocks;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_cache_types::{Mutation, entries_path};
use crate::cache::DiskCache;
use crate::cache_lock::entry_lock_path;
use crate::cache_types::{Kind, ReporterMock, legacy_render_namespace};
use crate::render_store::{RenderDisk, SegmentCache};
use crate::storage::SystemStorage;

#[test]
fn opening_the_render_layout_retires_only_unlocked_legacy_entries() {
    let root = tempfile::tempdir().unwrap();
    let path = root.path().canonicalize().unwrap().join("cache");
    let cancellation = Arc::new(Token::default());
    let cache = Arc::new(DiskCache {
        root: path.clone(),
        source_bytes: 0,
        dependency_bytes: 0,
        storage: Arc::new(SystemStorage {
            root: path,
            cancellation: cancellation.clone(),
            flush: Arc::new(SystemFlush),
        }),
        locks: Arc::new(SystemLocks),
        clock: Arc::new(SystemClock::default()),
        cancellation,
        reporter: Arc::new(Unimock::new(
            ReporterMock::opened.each_call(matching!(_)).returns(()),
        )),
    });
    let legacy = legacy_render_namespace(&cache.root);
    let entries = entries_path(&legacy);
    let held = "11".repeat(32);
    let free = "22".repeat(32);
    let current = "33".repeat(32);
    cache.storage.prepare(&entries.join(&held)).unwrap();
    cache.storage.prepare(&entries.join(&free)).unwrap();
    cache.storage.prepare(&legacy.join("locks")).unwrap();

    let disk = RenderDisk::new(cache.clone(), 1024 * 1024);
    {
        let _state = cache
            .bundle_lock(&legacy.join("state.lock"), false)
            .unwrap()
            .unwrap();
        assert_eq!(disk.entries().unwrap(), Some(Vec::new()));
        assert!(entries.join(&free).is_dir());
    }
    assert_eq!(
        disk.replace(&current, b"segment").unwrap(),
        Mutation::Written
    );

    {
        let _entry = cache
            .bundle_lock(&entry_lock_path(&legacy, Kind::Renders, &held), true)
            .unwrap()
            .unwrap();
        let reopened = RenderDisk::new(cache.clone(), 1024 * 1024);
        assert_eq!(reopened.entries().unwrap(), Some(vec![current.clone()]));
        assert!(entries.join(&held).is_dir());
        assert!(!entries.join(&free).exists());
    }
    let reopened = RenderDisk::new(cache, 1024 * 1024);
    assert_eq!(reopened.entries().unwrap(), Some(vec![current]));
    assert_eq!(fs::read_dir(entries).unwrap().count(), 0);
}
