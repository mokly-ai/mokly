//! The last kill after a clean exit is silent, also when a setuid program still runs on macOS.

use mokly_sidecar::pool::SidecarPool;
use mokly_test_support::capture::Trace;
use mokly_test_support::reap_order::Root;
use tracing::Level;

use crate::last_kill::scene::{Scene, request};

#[test]
fn a_clean_exit_ends_the_remaining_children_without_an_error_or_a_lost_slot() {
    let scene = Scene::new(1);
    let trace = Trace::default();
    let left = trace.in_scope(|| {
        request(&scene.pool, "", "setuid-child").unwrap();
        scene.pool.release_idle().unwrap();
        let left = scene.survivors();
        request(&scene.pool, "", "").unwrap();
        scene.pool.shutdown().unwrap();
        left
    });
    assert_eq!(left, Vec::<u32>::new());
    assert_eq!(scene.survivors(), Vec::<u32>::new());
    let reports: Vec<_> = trace
        .events()
        .into_iter()
        .filter(|event| event.level <= Level::WARN)
        .collect();
    assert!(reports.is_empty(), "{reports:?}");
    // One kill for each process: a failed last kill would come again from the drop.
    let watched = scene.watched();
    assert_eq!(watched.roots().len(), 2);
    assert_eq!(watched.states(), [Root::Unreaped, Root::Unreaped]);
}
