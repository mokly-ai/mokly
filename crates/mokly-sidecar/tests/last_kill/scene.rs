//! A pool of real sidecars that reports each step at the end of a process.

use std::collections::BTreeSet;
use std::path::Path;
use std::process::{Child, Command};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use mokly_model::message_text::MessageText;
use mokly_platform::error;
use mokly_platform::processes::{AttachFailure, ProcessGroup, ProcessGroups, ProcessTree};
use mokly_sidecar::error::Result;
use mokly_sidecar::methods::{Call, ModuleResolution, ProcessCss};
use mokly_sidecar::pool::{Pool, SidecarPool};
use mokly_sidecar::pool_options::{Launch, PoolOptions};
use mokly_sidecar::process_clock::{SystemClock, Wait};
use mokly_sidecar::process_factory::NodeFactory;
use mokly_sidecar::process_memory::{MemoryFactory, ResidentMemory};
use mokly_sidecar::wire::{Frame, MethodResult};
use mokly_sidecar::workers::{Clock, Diagnostics};
use mokly_test_support::reap_order::Watched;
use sysinfo::{Process, ProcessRefreshKind, ProcessStatus, ProcessesToUpdate, System};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Step {
    /// The wait for a reply starts, after the request went to the process.
    Reply,
    /// The wait for the exit starts.
    Exit,
    /// The process exited, and the wait for its standard error starts.
    Drain,
    /// A kill of the process tree starts.
    Kill,
    /// A kill of the process tree is over.
    Killed,
}

type Hook = Arc<dyn Fn(Step) + Send + Sync>;

struct Quiet;
impl Diagnostics for Quiet {
    fn emit(&self, _: &MessageText) {}
}

#[derive(Clone)]
struct Memory(Arc<AtomicU64>);
impl MemoryFactory for Memory {
    fn monitor(&self, _: u32) -> Box<dyn ResidentMemory> {
        Box::new(self.clone())
    }
}
impl ResidentMemory for Memory {
    fn resident_bytes(&self, _: bool) -> Result<u64> {
        Ok(self.0.load(Ordering::SeqCst))
    }
}

/// No step of a correct run takes this long. The limit turns a missed step into a failure.
const LIMIT: Duration = Duration::from_secs(60);

/// Wait for an event that each correct run sends.
pub(crate) fn expect(events: &Receiver<()>, event: &str) {
    if events.recv_timeout(LIMIT) == Err(RecvTimeoutError::Timeout) {
        panic!("{event} did not come");
    }
}

/// Only an exit ends a wait, so no test depends on the grace period.
struct ExitOnly {
    system: SystemClock,
    hook: Hook,
}
impl Clock for ExitOnly {
    fn now_ms(&self) -> u64 {
        self.system.now_ms()
    }
}
impl Wait for ExitOnly {
    fn frame(&self, frames: &Receiver<Result<Frame>>, at: u64, timeout: u64) -> Result<Frame> {
        (self.hook)(Step::Reply);
        self.system.frame(frames, at, timeout)
    }
    fn exited(&self, exit: &Receiver<()>, _: u64) -> bool {
        (self.hook)(Step::Exit);
        expect(exit, "the exit");
        true
    }
    fn drained(&self, drained: &Receiver<()>, _: u64) -> bool {
        (self.hook)(Step::Drain);
        expect(drained, "the end of standard error");
        true
    }
    fn exited_after_kill(&self, _: &Receiver<()>) {
        unreachable!("no wait ends at its deadline")
    }
}

/// System process groups that report each kill.
struct Groups {
    watched: Watched,
    hook: Hook,
}
struct Group {
    inner: Box<dyn ProcessGroup>,
    hook: Hook,
}
impl ProcessGroups for Groups {
    fn configure(&self, command: &mut Command) -> error::Result<()> {
        self.watched.configure(command)
    }
    fn configure_plain(&self, command: &mut Command) -> error::Result<()> {
        self.watched.configure_plain(command)
    }
    fn attach(&self, child: Child) -> std::result::Result<ProcessTree, AttachFailure> {
        let (child, inner) = self.watched.attach(child)?.into_parts();
        let hook = self.hook.clone();
        Ok(ProcessTree::new(child, Box::new(Group { inner, hook })))
    }
    fn kill_unattached(&self, child: &Child) -> error::Result<()> {
        self.watched.kill_unattached(child)
    }
}
impl ProcessGroup for Group {
    fn terminate(&self) -> error::Result<()> {
        self.inner.terminate()
    }
    fn kill(&self) -> error::Result<()> {
        (self.hook)(Step::Kill);
        let result = self.inner.kill();
        (self.hook)(Step::Killed);
        result
    }
}

pub(crate) struct Scene {
    pub(crate) pool: Arc<Pool>,
    pub(crate) hook: Arc<OnceLock<Hook>>,
    groups: Arc<Groups>,
    memory: Memory,
}

impl Scene {
    pub(crate) fn new(size: usize) -> Self {
        let installed: Arc<OnceLock<Hook>> = Arc::default();
        let current = installed.clone();
        let hook: Hook = Arc::new(move |step| {
            if let Some(hook) = current.get() {
                hook(step);
            }
        });
        let clock = Arc::new(ExitOnly {
            system: SystemClock::new(),
            hook: hook.clone(),
        });
        let groups = Arc::new(Groups {
            watched: Watched::default(),
            hook,
        });
        let memory = Memory(Arc::new(AtomicU64::new(1)));
        let factory = NodeFactory::new(
            groups.clone(),
            clock.clone(),
            Arc::new(Quiet),
            Arc::new(memory.clone()),
        );
        let launch = Launch {
            capture_durability: false,
            node: "node".into(),
            entry: Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../tests/fixtures/sidecar/closed-pipe-child.mjs"),
            repository: env!("CARGO_MANIFEST_DIR").into(),
            version: "test".into(),
        };
        let options = PoolOptions {
            size: size.try_into().unwrap(),
            timeout_ms: None,
        };
        Self {
            pool: Arc::new(Pool::new(Arc::new(factory), clock, launch, options)),
            hook: installed,
            groups,
            memory,
        }
    }

    /// Let the next request of each used process recycle it.
    pub(crate) fn exceed_memory(&self) {
        self.memory.0.store(1_073_741_825, Ordering::SeqCst);
    }

    pub(crate) fn watched(&self) -> &Watched {
        &self.groups.watched
    }

    /// The processes of all sidecar trees that still run after the kernel had time to end each
    /// signalled one. A tree keeps the session of its sidecar.
    pub(crate) fn survivors(&self) -> Vec<u32> {
        let sessions = self.watched().roots().into_iter().collect::<BTreeSet<_>>();
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let live = live(&sessions, |_| {});
            if live.is_empty() || Instant::now() >= deadline {
                return live;
            }
            thread::yield_now();
        }
    }

    /// Kill what the pool under test left, so that a held stop ends and no process stays.
    pub(crate) fn clean_up(&self) {
        let sessions = self.watched().roots().into_iter().collect();
        live(&sessions, |process| {
            process.kill();
        });
    }
}

impl Drop for Scene {
    fn drop(&mut self) {
        if thread::panicking() {
            self.clean_up();
        }
    }
}

/// Send one request that needs a process of the source folder `root`.
pub(crate) fn request(pool: &Pool, root: &str, text: &str) -> Result<MethodResult> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join(root);
    pool.request(Call::ProcessCss(ProcessCss {
        context: root.display().to_string(),
        source_root: root.display().to_string(),
        repository_roots: Vec::new(),
        module_resolution: ModuleResolution::default(),
        postcss: "postcss.mjs".into(),
        source_path: "source.css".into(),
        text: text.into(),
    }))
}

fn live(sessions: &BTreeSet<u32>, each: impl Fn(&Process)) -> Vec<u32> {
    let mut table = System::new();
    table.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().without_tasks(),
    );
    table
        .processes()
        .iter()
        .filter(|(_, process)| {
            process
                .session_id()
                .is_some_and(|session| sessions.contains(&session.as_u32()))
                && !matches!(
                    process.status(),
                    ProcessStatus::Zombie | ProcessStatus::Dead
                )
        })
        .map(|(pid, process)| {
            each(process);
            pid.as_u32()
        })
        .collect()
}
