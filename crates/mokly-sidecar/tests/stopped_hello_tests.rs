//! A stop that ends the hello of a return pass is no crash. A process that crashed by itself
//! before the stop reached it stays a crash, and its standard error still arrives.
#![cfg(unix)]

use std::fs;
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
use mokly_sidecar::wire::Frame;
use mokly_sidecar::workers::{Clock, Diagnostics};
use sysinfo::{Pid, ProcessRefreshKind, ProcessStatus, ProcessesToUpdate, System};

const ALLOWANCE: Duration = Duration::from_secs(30);

/// The standard error of the processes, which also names the pending process.
struct Lines {
    text: Mutex<Vec<String>>,
    pending: SyncSender<u32>,
}
impl Lines {
    fn contain(&self, line: &str) -> bool {
        self.text.lock().unwrap().iter().any(|text| text == line)
    }
}
impl Diagnostics for Lines {
    fn emit(&self, message: &MessageText) {
        let text = message.joined();
        if let Some(pid) = text.strip_prefix("pending ") {
            self.pending.send(pid.parse().unwrap()).unwrap();
        }
        self.text.lock().unwrap().push(text);
    }
}

struct Memory;
impl MemoryFactory for Memory {
    fn monitor(&self, _: u32) -> Box<dyn ResidentMemory> {
        Box::new(Memory)
    }
}
impl ResidentMemory for Memory {
    fn resident_bytes(&self, _: bool) -> Result<u64> {
        Ok(1)
    }
}

/// Holds the end of the output of a process until the test lets the pool see it.
struct Held {
    system: SystemClock,
    seen: Mutex<Receiver<()>>,
}
impl Clock for Held {
    fn now_ms(&self) -> u64 {
        self.system.now_ms()
    }
}
impl Wait for Held {
    fn frame(&self, frames: &Receiver<Result<Frame>>, at: u64, timeout: u64) -> Result<Frame> {
        let frame = self.system.frame(frames, at, timeout);
        if frame.is_err() {
            self.seen.lock().unwrap().recv_timeout(ALLOWANCE).unwrap();
        }
        frame
    }
    fn exited(&self, exit: &Receiver<()>, at: u64) -> bool {
        self.system.exited(exit, at)
    }
    fn drained(&self, drained: &Receiver<()>, at: u64) -> bool {
        self.system.drained(drained, at)
    }
    fn exited_after_kill(&self, exit: &Receiver<()>) {
        self.system.exited_after_kill(exit);
    }
}

fn running(pid: u32) -> bool {
    let pid = Pid::from_u32(pid);
    let mut table = System::new();
    table.refresh_processes_specifics(
        ProcessesToUpdate::Some(&[pid]),
        true,
        ProcessRefreshKind::nothing().without_tasks(),
    );
    table.process(pid).is_some_and(|process| {
        !matches!(
            process.status(),
            ProcessStatus::Zombie | ProcessStatus::Dead
        )
    })
}

/// Run a return pass whose head process never answers hello, or crashes in it. Then `stop` the
/// pool, and let the pass see the end of the process. Return its result and the diagnostics.
fn pass(crash: bool, stop: impl FnOnce(&Pool)) -> (Result<bool>, Vec<String>) {
    let folder = tempfile::tempdir().unwrap();
    let (base, head) = (folder.path().join("base"), folder.path().join("head"));
    fs::create_dir(&base).unwrap();
    fs::create_dir(&head).unwrap();
    fs::write(head.join("pending"), "").unwrap();
    if crash {
        fs::write(head.join("crash"), "").unwrap();
    }
    let (release, seen) = sync_channel(1);
    let (sender, pending) = sync_channel(1);
    let clock = Arc::new(Held {
        system: SystemClock::new(),
        seen: Mutex::new(seen),
    });
    let lines = Arc::new(Lines {
        text: Mutex::default(),
        pending: sender,
    });
    let factory = NodeFactory::new(
        Arc::new(SystemProcessGroups),
        clock.clone(),
        lines.clone(),
        Arc::new(Memory),
    );
    let launch = Launch {
        capture_durability: false,
        node: "node".into(),
        entry: Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/sidecar/stopped-hello.mjs"),
        repository: head,
        version: "test".into(),
    };
    let options = PoolOptions {
        size: 1.try_into().unwrap(),
        timeout_ms: None,
    };
    let pool = Arc::new(Pool::new(Arc::new(factory), clock, launch, options));
    pool.request(Call::ProcessCss(ProcessCss {
        context: "base".into(),
        source_root: base.display().to_string(),
        repository_roots: Vec::new(),
        module_resolution: ModuleResolution::default(),
        postcss: "postcss.mjs".into(),
        source_path: "source.css".into(),
        text: String::new(),
    }))
    .unwrap();
    pool.schedule_head_return();
    let maintained = pool.clone();
    let maintenance = thread::spawn(move || maintained.maintain_head_return());
    let pid = pending.recv_timeout(ALLOWANCE).unwrap();
    let deadline = Instant::now() + ALLOWANCE;
    while crash && (running(pid) || !lines.contain("broken module")) {
        assert!(Instant::now() < deadline, "the process did not crash");
        thread::yield_now();
    }
    stop(&pool);
    release.send(()).unwrap();
    let outcome = maintenance.join().unwrap();
    pool.abort().unwrap();
    assert!(!running(pid));
    let text = lines.text.lock().unwrap().clone();
    (outcome, text)
}

#[test]
fn a_stop_that_ends_a_running_hello_is_no_failure() {
    for stop in [
        |pool: &Pool| pool.cancel_requests().unwrap(),
        |pool: &Pool| pool.shutdown().unwrap(),
        |pool: &Pool| pool.abort().unwrap(),
    ] {
        let (outcome, _) = pass(false, stop);
        assert!(matches!(outcome, Ok(true)), "{outcome:?}");
    }
}

#[test]
fn a_crash_before_the_stop_reaches_the_process_stays_a_crash() {
    for stop in [
        |_: &Pool| {},
        |pool: &Pool| pool.cancel_requests().unwrap(),
        |pool: &Pool| pool.abort().unwrap(),
    ] {
        let (outcome, lines) = pass(true, stop);
        assert!(matches!(outcome, Err(Error::Crashed)), "{outcome:?}");
        assert!(lines.contains(&"broken module".to_owned()), "{lines:?}");
    }
}
