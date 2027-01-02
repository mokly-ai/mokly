//! Node process composition with inherited environment and whole-tree ownership.

use std::env;
use std::fs;
use std::io;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::{Arc, Mutex, mpsc};

use mokly_platform::processes::ProcessGroups;
use mokly_platform::programs;
use mokly_platform::volumes::{CaptureVolumes, SystemCaptureVolumes};

use crate::capture_hint::CaptureHint;
use crate::client::Client;
use crate::error::{Error, InternalError, Result};
use crate::pool_options::Launch;
use crate::postcss_phase::PhaseState;
use crate::preload_digest::KnownPreloads;
use crate::process_clock::Wait;
use crate::process_completion::{ProcessCompletion, complete};
use crate::process_control::ProcessControl;
use crate::process_environment;
use crate::process_io::{read_diagnostics, read_frames, write_frames};
use crate::process_memory::MemoryFactory;
use crate::process_parent::{ParentSpawn, ParentSpawner};
use crate::process_reaper::{Reaper, retire_unattached};
use crate::process_startup::StartupTiming;
use crate::process_threads::{PipeThreads, SystemPipeThreads};
use crate::process_transport::{Deadlines, PipeTransport};
use crate::process_worker::{ForwardEvents, ProcessWorker};
use crate::workers::{Diagnostics, SpawnFailure, Spawned, WorkerControl, WorkerFactory};

/// Concrete worker factory, assembled once by the executable composition root.
pub struct NodeFactory {
    pub(super) parent: Arc<dyn ParentSpawn>,
    pub(super) groups: Arc<dyn ProcessGroups>,
    pub(super) clock: Arc<dyn Wait>,
    diagnostics: Arc<dyn Diagnostics>,
    memory: Arc<dyn MemoryFactory>,
    timings: bool,
    limit_heap_growth: bool,
    volumes: Arc<dyn CaptureVolumes>,
    pub(super) threads: Arc<dyn PipeThreads>,
    pub(super) installation: Option<PathBuf>,
    pub(super) preloads: Mutex<KnownPreloads>,
}

impl NodeFactory {
    /// Inject host primitives, monotonic deadlines, and the terminal reporter.
    pub fn new(
        groups: Arc<dyn ProcessGroups>,
        clock: Arc<dyn Wait>,
        diagnostics: Arc<dyn Diagnostics>,
        memory: Arc<dyn MemoryFactory>,
    ) -> Self {
        Self {
            parent: Arc::new(ParentSpawner::default()),
            groups,
            clock,
            diagnostics,
            memory,
            timings: false,
            limit_heap_growth: false,
            volumes: Arc::new(SystemCaptureVolumes),
            threads: Arc::new(SystemPipeThreads),
            installation: None,
            preloads: Mutex::default(),
        }
    }

    /// Enable sidecar timing records through hello and forward their stderr lines.
    pub fn with_timings(mut self, enabled: bool) -> Self {
        self.timings = enabled;
        self
    }

    /// Request a fixed V8 heap growth factor when Node supports the flag.
    pub fn with_heap_growth(mut self, enabled: bool) -> Self {
        self.limit_heap_growth = enabled;
        self
    }

    /// Name the working repository. A process with another source root finds the modules of
    /// `NODE_OPTIONS` there.
    pub fn with_installation(mut self, repository: PathBuf) -> Self {
        self.installation = Some(repository);
        self
    }

    /// Inject the host thread creation boundary for pipe startup.
    pub fn with_threads(mut self, threads: Arc<dyn PipeThreads>) -> Self {
        self.threads = threads;
        self
    }
}

impl NodeFactory {
    /// The Node program of a launch.
    pub(super) fn node(launch: &Launch) -> Result<PathBuf> {
        let path = env::var_os("PATH").unwrap_or_default();
        programs::resolve(&launch.node, &path, &env::current_dir).map_err(|_| Error::Unavailable {
            part: launch.node.display().to_string(),
        })
    }

    /// Prepare Node with the canonical source directory as its working
    /// directory and `PWD`. `dunce::canonicalize` avoids the Windows `\\?\` verbatim form
    /// that `std::fs::canonicalize` returns, which many Node tools do not handle.
    /// Node resolves through the absolute entries of the inherited `PATH`, or
    /// against the current folder for a relative path. The command comes back
    /// with the resolved Node.
    fn command(&self, launch: &Launch) -> Result<(Command, PathBuf)> {
        if !matches!(fs::metadata(&launch.entry), Ok(metadata) if metadata.is_file()) {
            return Err(Error::Unavailable {
                part: launch.entry.display().to_string(),
            });
        }
        if !matches!(fs::metadata(&launch.repository), Ok(metadata) if metadata.is_dir()) {
            return Err(Error::Unavailable {
                part: launch.repository.display().to_string(),
            });
        }
        let repository = match dunce::canonicalize(&launch.repository) {
            Ok(repository) => repository,
            Err(_) => {
                return Err(Error::Unavailable {
                    part: launch.repository.display().to_string(),
                });
            }
        };
        let node = Self::node(launch)?;
        let mut command = Command::new(&node);
        command
            .arg(&launch.entry)
            .current_dir(&repository)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        process_environment::apply(
            &mut command,
            std::env::vars_os().map(|(name, _)| name),
            &repository,
            cfg!(windows),
            self.limit_heap_growth,
        );
        if let Some(options) = self.base_options(&node, &launch.entry, &repository) {
            command.env("NODE_OPTIONS", options);
        }
        if let Err(source) = self.groups.configure(&mut command) {
            return Err(InternalError::Platform { source }.into());
        }
        Ok((command, node))
    }

    fn spawn_owned(
        &self,
        launch: &Launch,
        mut process: Child,
        startup: Arc<StartupTiming>,
    ) -> Result<Spawned> {
        let pid = process.id();
        let pipes = (
            process.stdin.take(),
            process.stdout.take(),
            process.stderr.take(),
        );
        // The tree reaps the child only when its last reference drops, after
        // the final signal, so no signal can reach a reused group number.
        let (mut child, group) = match self.groups.attach(process) {
            Ok(tree) => {
                let tree = Arc::new(tree);
                let groups = Arc::clone(&self.groups);
                let reaper = Reaper::new(Arc::clone(&tree), Arc::clone(&startup), groups);
                (reaper, tree)
            }
            Err(failure) => {
                let source = retire_unattached(failure, &startup, self.groups.as_ref());
                return Err(InternalError::Platform { source }.into());
            }
        };
        let (Some(stdin), Some(stdout), Some(stderr)) = pipes else {
            return Err(InternalError::Io {
                source: io::Error::other("the sidecar pipes are missing"),
            }
            .into());
        };
        let memory = Arc::from(self.memory.monitor(pid));
        let discover_memory = Arc::new(AtomicBool::new(false));
        let (outgoing, outgoing_frames) = mpsc::sync_channel(2);
        let (incoming_frames, incoming) = mpsc::sync_channel(2);
        let (exited_tx, exited) = mpsc::sync_channel(1);
        let (drained, diagnostics_done) = mpsc::sync_channel(1);
        let control: Arc<dyn WorkerControl> = Arc::new(ProcessControl {
            memory: Arc::clone(&memory),
            discover_memory: Arc::clone(&discover_memory),
            group,
            outgoing: outgoing.clone(),
            exited: Mutex::new(exited),
            drained: Mutex::new(diagnostics_done),
            clock: Arc::clone(&self.clock),
            startup: Arc::downgrade(&startup),
            ended: Mutex::new(false),
        });
        child.attached(Arc::clone(&control));
        let reporting = self
            .diagnostics
            .for_source_root(&launch.repository)
            .unwrap_or_else(|| self.diagnostics.clone());
        let diagnostics = reporting.clone();
        let timings = self.timings;
        let phases = PhaseState::default();
        let diagnostic_phases = phases.clone();
        let frame_discovery = discover_memory.clone();
        let text = reporting.clone();
        let tasks: Vec<Box<dyn FnOnce() + Send>> = vec![
            Box::new(move || write_frames(stdin, outgoing_frames)),
            Box::new(move || read_frames(stdout, incoming_frames, frame_discovery, text)),
            Box::new(move || {
                read_diagnostics(stderr, diagnostics, timings, diagnostic_phases);
                let _ = drained.send(());
            }),
            Box::new(move || {
                child.started();
                complete(&mut ProcessCompletion { child }, exited_tx);
            }),
        ];
        for task in tasks {
            if let Err(source) = self.threads.spawn(task) {
                let span = startup.stop();
                let _scope = span.enter();
                return Err(InternalError::Io { source }.into());
            }
        }
        let deadlines = Arc::new(Deadlines {
            absolute: AtomicU64::new(0),
            duration: AtomicU64::new(0),
        });
        let transport = PipeTransport {
            outgoing,
            incoming,
            clock: Arc::clone(&self.clock),
            deadlines: Arc::clone(&deadlines),
        };
        let client = Client::new(
            Box::new(transport),
            Box::new(ForwardEvents {
                diagnostics: reporting.clone(),
                phases: phases.clone(),
            }),
            launch.version.clone(),
        )
        .with_timings(self.timings)
        .with_capture(
            launch
                .capture_durability
                .then(|| CaptureHint::from_volumes(self.volumes.local())),
        );
        startup.hand_off();
        Ok(Spawned {
            worker: Box::new(ProcessWorker {
                diagnostics: reporting,
                client: Box::new(client),
                clock: Arc::clone(&self.clock),
                memory,
                discover_memory,
                deadlines,
                phases,
            }),
            control,
        })
    }
}

impl WorkerFactory for NodeFactory {
    fn preloads(&self, launch: &Launch) -> Option<String> {
        self.repository_preloads(launch)
    }

    fn spawn(&self, launch: &Launch) -> std::result::Result<Spawned, SpawnFailure> {
        let (command, node) = match self.command(launch) {
            Ok(prepared) => prepared,
            Err(error) => return Err(SpawnFailure::NotStarted(error)),
        };
        let startup = Arc::new(StartupTiming::default());
        let child = match self.parent.spawn(command) {
            Ok(child) => child,
            Err(_) => {
                return Err(SpawnFailure::NotStarted(Error::Unavailable {
                    part: node.display().to_string(),
                }));
            }
        };
        match self.spawn_owned(launch, child, startup) {
            Ok(spawned) => Ok(spawned),
            Err(error) => Err(SpawnFailure::Started(error)),
        }
    }
}
