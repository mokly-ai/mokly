//! The executable supplies the npm version and the command's cache to the graph runtime.

use std::sync::Arc;

use mokly_cli::cancellation::BuildCancellation;
use mokly_cli::version::VERSION;
use mokly_graph::cache::RenderCache;
use mokly_graph::workers::RenderWorkers;
use unimock::Unimock;

#[test]
fn graph_runtime_version_equals_the_embedded_npm_version() {
    let runtime = super::runtime(
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        Arc::new(Unimock::new(())),
    );
    assert_eq!(runtime.version, VERSION);
}

#[test]
fn graph_runtime_shares_the_command_cache_with_its_other_readers() {
    let cache: Arc<dyn RenderCache> = super::cache();
    let runtime = super::runtime(
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        cache.clone(),
    );
    assert!(Arc::ptr_eq(&runtime.cache, &cache));
    assert_eq!(cache.stats().bytes, 0);
}

#[test]
fn serve_keeps_its_capture_workers_without_creating_a_counter() {
    let workers: Arc<dyn RenderWorkers> = Arc::new(Unimock::new(()));
    let (serve_workers, counts) = super::capture_reporting(workers.clone(), None);
    assert!(Arc::ptr_eq(&serve_workers, &workers));
    assert!(counts.is_none());
}
