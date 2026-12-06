//! Isolated fixture consumers and captured real-sidecar requests.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, mpsc};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_graph::cache::MemoryCache;
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_graph::workers::ThreadWorkers;
use mokly_platform::processes::SystemProcessGroups;
use mokly_render::physical_inputs::SystemPhysicalInputs;
use mokly_render::runtime::Runtime;
use mokly_sidecar::methods::Call;
use mokly_sidecar::operations::Operation;
use mokly_sidecar::pool::{Pool, SidecarPool};
use mokly_sidecar::pool_options::{Launch, PoolOptions};
use mokly_sidecar::process_clock::SystemClock;
use mokly_sidecar::process_factory::NodeFactory;
use mokly_sidecar::process_memory::SystemMemory;
use mokly_sidecar::wire::MethodResult;
use mokly_sidecar::workers::Diagnostics;
use tempfile::TempDir;

use super::process_counts::{CountedFactory, ProcessCounts};

#[path = "../../../../tests/rust/package_version.rs"]
pub(super) mod package_version;

struct Reporter {
    messages: Mutex<Vec<String>>,
    counts: Arc<ProcessCounts>,
}
impl Diagnostics for Reporter {
    fn operation(&self, operation: Operation, pid: u32) {
        self.counts.record(operation, pid);
    }

    fn emit(&self, message: &str) {
        eprintln!("{message}");
        self.messages.lock().unwrap().push(message.into());
    }
}

type GenerationRelease = (mpsc::Sender<String>, mpsc::Receiver<()>);

pub(super) struct CapturedPool {
    inner: Arc<dyn SidecarPool>,
    pub(super) calls: Mutex<Vec<Call>>,
    release: Mutex<Option<GenerationRelease>>,
}

impl CapturedPool {
    pub(super) fn new(inner: Arc<dyn SidecarPool>) -> Self {
        Self {
            inner,
            calls: Mutex::default(),
            release: Mutex::default(),
        }
    }

    pub(super) fn hold_next_generation_release(
        &self,
    ) -> (mpsc::Receiver<String>, mpsc::Sender<()>) {
        let (entered, releasing) = mpsc::channel();
        let (finish, waiting) = mpsc::channel();
        *self.release.lock().unwrap() = Some((entered, waiting));
        (releasing, finish)
    }
}

impl SidecarPool for CapturedPool {
    fn served_generation(&self, generation: &str, epoch: u64) {
        self.inner.served_generation(generation, epoch);
    }
    fn release_generation(&self, generation: &str, epoch: u64) {
        let release = self.release.lock().unwrap().take();
        if let Some((entered, waiting)) = release {
            entered.send(generation.into()).unwrap();
            let _ = waiting.recv();
        }
        self.calls
            .lock()
            .unwrap()
            .push(Call::Dispose(mokly_sidecar::methods::Generation {
                generation: generation.into(),
            }));
        self.inner.release_generation(generation, epoch);
    }
    fn release_context(&self, context: &str) {
        self.calls.lock().unwrap().push(Call::DisposeContext(
            mokly_sidecar::bindings::DisposeContext {
                context: context.into(),
            },
        ));
        self.inner.release_context(context);
    }
    fn cancel_requests(&self) -> mokly_sidecar::error::Result<()> {
        self.inner.cancel_requests()
    }

    fn request(&self, call: Call) -> mokly_sidecar::error::Result<MethodResult> {
        self.calls.lock().unwrap().push(call.clone());
        self.inner.request(call)
    }
    fn abort(&self) -> mokly_sidecar::error::Result<()> {
        self.inner.abort()
    }
    fn shutdown(&self) -> mokly_sidecar::error::Result<()> {
        self.inner.shutdown()
    }
}

pub(super) struct Consumer {
    pub(super) directory: TempDir,
    pub(super) runtime: Arc<Runtime>,
    pub(super) pool: Arc<CapturedPool>,
    pub(super) processes: Arc<ProcessCounts>,
}

impl Consumer {
    pub(super) fn new() -> Self {
        Self::with_sidecars("javascript", 2)
    }
    pub(super) fn single() -> Self {
        Self::with_sidecars("javascript", 1)
    }
    /// A consumer of another fixture under `tests/fixtures`, with two sidecars.
    pub(super) fn fixture(name: &str) -> Self {
        Self::with_sidecars(name, 2)
    }
    fn with_sidecars(fixture: &str, sidecars: usize) -> Self {
        let workspace = workspace();
        let directory = tempfile::tempdir().unwrap();
        copy(
            &workspace.join("tests/fixtures").join(fixture),
            directory.path(),
        );
        link_directory(
            &workspace.join("node_modules"),
            &directory.path().join("node_modules"),
        );
        let clock = Arc::new(SystemClock::new());
        let processes = Arc::new(ProcessCounts::default());
        let sidecar = Pool::new(
            Arc::new(CountedFactory {
                inner: Arc::new(NodeFactory::new(
                    Arc::new(SystemProcessGroups),
                    clock.clone(),
                    Arc::new(Reporter {
                        messages: Mutex::default(),
                        counts: processes.clone(),
                    }),
                    Arc::new(SystemMemory),
                )),
                counts: processes.clone(),
            }),
            clock,
            Launch {
                capture_durability: false,
                node: "node".into(),
                entry: workspace.join("packages/mokly/dist/sidecar.js"),
                repository: directory.path().into(),
                version: package_version::read(),
            },
            PoolOptions {
                size: sidecars.try_into().unwrap(),
                timeout_ms: None,
            },
        );
        let pool = Arc::new(CapturedPool::new(Arc::new(sidecar)));
        let runtime = Arc::new(Runtime::new(
            Arc::new(WorkingTree),
            Arc::new(WorkingTree),
            Arc::new(SystemPhysicalInputs),
            pool.clone(),
            Arc::new(MemoryCache::new(16 * 1024 * 1024, 0)),
            Arc::new(ThreadWorkers::new(2).unwrap()),
            package_version::read(),
            None,
        ));
        Self {
            directory,
            runtime,
            pool,
            processes,
        }
    }

    pub(super) fn root(&self) -> &Path {
        self.directory.path()
    }

    /// The repository root as the configuration loader resolves it, such as the
    /// canonical `/private/var/...` form of a macOS temporary directory.
    pub(super) fn repository(&self) -> PathBuf {
        self.config().repo_root
    }

    /// Drop the link to the workspace installation, as a base extraction has none.
    pub(super) fn without_installation(&self) {
        unlink_directory(&self.root().join("node_modules"));
    }

    pub(super) fn config(&self) -> ResolvedConfig {
        let loader: &dyn ConfigLoader = &Loader {
            tree: Arc::new(WorkingTree),
        };
        loader.load(self.root(), None).unwrap()
    }

    pub(super) fn prepare(&self) -> mokly_catalogue::error::Result<PreparedCatalogue> {
        let builder: &dyn CatalogueBuilder = &Builder {
            tree: Arc::new(WorkingTree),
            discovery: Arc::new(Discoverer {
                tree: Arc::new(WorkingTree),
            }),
            definitions: self.runtime.clone(),
        };
        builder.prepare(&self.config(), None)
    }

    pub(super) fn generation(&self, prepared: PreparedCatalogue) -> Arc<dyn RenderGeneration> {
        let factory: &dyn GraphFactory = self.runtime.as_ref();
        factory
            .create(&self.config())
            .unwrap()
            .prepare(self.config(), prepared, None)
            .unwrap()
    }

    pub(super) fn write(&self, path: &str, text: &str) {
        let path = self.root().join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    pub(super) fn replace(&self, path: &str, from: &str, to: &str) {
        let path = self.root().join(path);
        let text = fs::read_to_string(&path).unwrap();
        assert!(
            text.contains(from),
            "fixture must contain replacement target {from:?}"
        );
        fs::write(path, text.replace(from, to)).unwrap();
    }
}

impl Drop for Consumer {
    fn drop(&mut self) {
        let result = self.pool.shutdown();
        if std::thread::panicking() {
            if let Err(error) = result {
                eprintln!("consumer sidecar shutdown failed during panic: {error}");
            }
        } else {
            result.unwrap();
        }
    }
}

/// The repository root in the plain canonical form that Node resolves. On
/// Windows, `fs::canonicalize` returns a `\\?\` path, and Node does not
/// treat it as the same root as the plain drive path.
pub(super) fn workspace() -> PathBuf {
    dunce::canonicalize(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")).unwrap()
}

/// Link `link` to the directory `target` on every platform.
pub(super) fn link_directory(target: &Path, link: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, link).unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_dir(target, link).unwrap();
}

/// Remove a directory link. Windows removes a directory link as a directory.
pub(super) fn unlink_directory(link: &Path) {
    #[cfg(windows)]
    fs::remove_dir(link).unwrap();
    #[cfg(not(windows))]
    fs::remove_file(link).unwrap();
}

fn copy(source: &Path, destination: &Path) {
    fs::create_dir_all(destination).unwrap();
    for entry in fs::read_dir(source).unwrap() {
        let entry = entry.unwrap();
        let target = destination.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}
