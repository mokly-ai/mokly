//! A stop reaches a real sidecar and its child process while a planned end waits for the
//! exit, and a root switch starts no process before the old sidecar exits.
#![cfg(unix)]

use std::path::Path;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use mokly_model::message_text::MessageText;
use mokly_platform::processes::SystemProcessGroups;
use mokly_sidecar::error::{Error, Result};
use mokly_sidecar::methods::{Call, ModuleResolution, ProcessCss};
use mokly_sidecar::pool::{Pool, SidecarPool};
use mokly_sidecar::pool_options::{Launch, PoolOptions};
use mokly_sidecar::process_clock::{SystemClock, Wait};
use mokly_sidecar::process_factory::NodeFactory;
use mokly_sidecar::process_memory::{MemoryFactory, ResidentMemory};
use mokly_sidecar::wire::{Frame, MethodResult};
use mokly_sidecar::workers::{Clock, Diagnostics, SpawnFailure, Spawned, WorkerFactory};
use sysinfo::{Pid, ProcessRefreshKind, ProcessStatus, ProcessesToUpdate, System};

struct Quiet;
impl Diagnostics for Quiet {
    fn emit(&self, _: &MessageText) {}
}

/// Every process exceeds the memory bound when `recycle` is set.
struct Memory {
    recycle: bool,
}
impl MemoryFactory for Memory {
    fn monitor(&self, _: u32) -> Box<dyn ResidentMemory> {
        Box::new(Sample(self.recycle))
    }
}
struct Sample(bool);
impl ResidentMemory for Sample {
    fn resident_bytes(&self, _: bool) -> Result<u64> {
        Ok(if self.0 { 1_073_741_825 } else { 1 })
    }
}

/// Every wait for an exit first reports itself, and only the exit ends it.
struct ExitOnly {
    system: SystemClock,
    waiting: SyncSender<()>,
}
impl Clock for ExitOnly {
    fn now_ms(&self) -> u64 {
        self.system.now_ms()
    }
}
impl Wait for ExitOnly {
    fn frame(&self, frames: &Receiver<Result<Frame>>, at: u64, timeout: u64) -> Result<Frame> {
        self.system.frame(frames, at, timeout)
    }
    fn exited(&self, exit: &Receiver<()>, _: u64) -> bool {
        let _ = self.waiting.try_send(());
        let _ = exit.recv();
        true
    }
    fn drained(&self, drained: &Receiver<()>, _: u64) -> bool {
        let _ = drained.recv();
        true
    }
    fn exited_after_kill(&self, exit: &Receiver<()>) {
        let _ = exit.recv();
    }
}

/// Records which earlier sidecars still run at each start.
struct Watched {
    factory: NodeFactory,
    sidecars: Mutex<Vec<u32>>,
    live_at_start: Mutex<Vec<Vec<u32>>>,
}
impl WorkerFactory for Watched {
    fn spawn(&self, launch: &Launch) -> std::result::Result<Spawned, SpawnFailure> {
        let live = live(&self.sidecars.lock().unwrap());
        self.live_at_start.lock().unwrap().push(live);
        self.factory.spawn(launch)
    }
}

struct Scene {
    pool: Arc<Pool>,
    factory: Arc<Watched>,
    trees: Mutex<Vec<u32>>,
    waiting: Receiver<()>,
}

impl Scene {
    fn new(recycle: bool) -> Self {
        let (sender, waiting) = sync_channel(1);
        let clock = Arc::new(ExitOnly {
            system: SystemClock::new(),
            waiting: sender,
        });
        let factory = Arc::new(Watched {
            factory: NodeFactory::new(
                Arc::new(SystemProcessGroups),
                clock.clone(),
                Arc::new(Quiet),
                Arc::new(Memory { recycle }),
            ),
            sidecars: Mutex::default(),
            live_at_start: Mutex::default(),
        });
        let launch = Launch {
            capture_durability: false,
            node: "node".into(),
            entry: Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../tests/fixtures/sidecar/planned-end-tree.mjs"),
            repository: env!("CARGO_MANIFEST_DIR").into(),
            version: "test".into(),
        };
        let options = PoolOptions {
            size: 1.try_into().unwrap(),
            timeout_ms: None,
        };
        Self {
            pool: Arc::new(Pool::new(factory.clone(), clock, launch, options)),
            factory,
            trees: Mutex::default(),
            waiting,
        }
    }

    /// Run one request, and record the sidecar and its child process.
    fn request(&self, root: &Path) -> Vec<u32> {
        let MethodResult::Css(css) = self.pool.request(call(root)).unwrap() else {
            panic!("CSS result required")
        };
        let tree: Vec<u32> = css
            .text
            .split(' ')
            .map(|pid| pid.parse().unwrap())
            .collect();
        self.factory.sidecars.lock().unwrap().push(tree[0]);
        self.trees.lock().unwrap().extend(&tree);
        tree
    }

    /// Abort the pool while `ending` waits for the exit, and expect the tree to end.
    fn stops(&self, ending: thread::JoinHandle<()>, tree: &[u32]) {
        self.waiting.recv_timeout(Duration::from_secs(30)).unwrap();
        self.pool.abort().unwrap();
        let deadline = Instant::now() + Duration::from_secs(10);
        while !ending.is_finished() && Instant::now() < deadline {
            thread::yield_now();
        }
        assert!(ending.is_finished(), "the stop did not reach the process");
        ending.join().unwrap();
        // The kernel ends the child process on its own after the last signal to the tree.
        while !live(tree).is_empty() && Instant::now() < deadline {
            thread::yield_now();
        }
        assert_eq!(live(tree), Vec::<u32>::new(), "tree {tree:?}");
    }
}

impl Drop for Scene {
    fn drop(&mut self) {
        let trees = self.trees.lock().unwrap().clone();
        let table = table(&trees);
        for pid in trees {
            if let Some(process) = table.process(Pid::from_u32(pid)) {
                process.kill();
            }
        }
    }
}

fn call(root: &Path) -> Call {
    Call::ProcessCss(ProcessCss {
        context: root.display().to_string(),
        source_root: root.display().to_string(),
        repository_roots: Vec::new(),
        module_resolution: ModuleResolution::default(),
        postcss: "postcss.mjs".into(),
        source_path: "source.css".into(),
        text: String::new(),
    })
}

fn table(pids: &[u32]) -> System {
    let mut table = System::new();
    let pids: Vec<_> = pids.iter().copied().map(Pid::from_u32).collect();
    table.refresh_processes_specifics(
        ProcessesToUpdate::Some(&pids),
        true,
        ProcessRefreshKind::nothing().without_tasks(),
    );
    table
}

fn live(pids: &[u32]) -> Vec<u32> {
    let table = table(pids);
    pids.iter()
        .copied()
        .filter(|pid| {
            table.process(Pid::from_u32(*pid)).is_some_and(|process| {
                !matches!(
                    process.status(),
                    ProcessStatus::Zombie | ProcessStatus::Dead
                )
            })
        })
        .collect()
}

#[test]
fn a_forced_stop_ends_a_released_sidecar_that_ignores_its_shutdown() {
    let scene = Scene::new(false);
    let tree = scene.request(Path::new(env!("CARGO_MANIFEST_DIR")));
    let pool = scene.pool.clone();
    let ending = thread::spawn(move || pool.release_idle().unwrap());
    scene.stops(ending, &tree);
}

#[test]
fn a_forced_stop_ends_a_recycled_sidecar_that_ignores_its_shutdown() {
    let scene = Scene::new(true);
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    // A new process answers one request before the memory rule can recycle it.
    let tree = scene.request(root);
    let pool = scene.pool.clone();
    let ending = thread::spawn(move || {
        let outcome = pool.request(call(root));
        assert!(matches!(outcome, Err(Error::Cancelled)), "{outcome:?}");
    });
    scene.stops(ending, &tree);
}

#[test]
fn a_root_switch_starts_no_process_before_the_old_sidecar_exits() {
    let scene = Scene::new(false);
    let old = scene.request(Path::new(env!("CARGO_MANIFEST_DIR")));
    let new = scene.request(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src"));
    assert_ne!(old, new);
    let live_at_start = scene.factory.live_at_start.lock().unwrap().clone();
    scene.pool.abort().unwrap();
    assert_eq!(live_at_start, [Vec::<u32>::new(), Vec::new()]);
}
