//! Command-owned writer startup, identity preparation, bootstrap, and join.

use std::mem;
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};

use mokly_graph::cache::RenderCache;
use mokly_graph::document_store::{DocumentStore, ReadOutcome};
use mokly_graph::write_activity::{WriteActivity, WriteReadiness};
use mokly_model::material::digest;

use crate::render_identity::NativeIdentity;
use crate::render_pending::{PendingState, Shared, StoreObserver, StoreWarning};
use crate::render_store::DocumentBackend;
use crate::render_writer::{self, DocumentWriter, WriterLimits};

/// Stable command context prepared on the existing optional writer.
#[derive(Clone)]
pub struct Startup {
    /// Running-image identity which never samples a replacement pathname.
    pub identity: Arc<dyn NativeIdentity>,
    /// Mokly version and target platform.
    pub context: String,
}

impl Startup {
    pub(crate) fn current(&self) -> Option<String> {
        let image = self.identity.current()?;
        Some(digest(
            format!("{}:{}:{image:?}", self.context.len(), self.context).as_bytes(),
        ))
    }
}

pub(crate) enum Preparation {
    Serve(Startup),
    OneShot(Startup),
}

/// The worker thread and its command's pending lease release.
pub(crate) struct Worker {
    thread: Option<JoinHandle<()>>,
    needs_release: bool,
}

impl Worker {
    fn join(&mut self) {
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

impl DocumentWriter {
    /// Suppress new optional units for the lifetime of local Serve work.
    pub fn activity(&self) -> Arc<dyn WriteActivity> {
        self.shared.admission.clone()
    }

    /// Bind a non-owning current-publication query after Serve creates its state.
    pub fn bind_readiness(&self, readiness: Arc<dyn WriteReadiness>) {
        self.shared.admission.bind(readiness);
    }

    /// Compose terminal diagnostics at the command boundary before starting the writer.
    pub fn observed(
        backend: Arc<dyn DocumentBackend>,
        cache: Arc<dyn RenderCache>,
        limits: WriterLimits,
        observer: Arc<dyn StoreObserver>,
    ) -> Self {
        Self::start(backend, cache, limits, observer, None, None)
    }

    /// Start identity and index preparation early, with document writes paused.
    pub fn prepared(
        backend: Arc<dyn DocumentBackend>,
        cache: Arc<dyn RenderCache>,
        limits: WriterLimits,
        observer: Arc<dyn StoreObserver>,
        startup: Startup,
    ) -> Self {
        Self::start(
            backend,
            cache,
            limits,
            observer,
            Some(Preparation::Serve(startup)),
            None,
        )
    }

    /// Prepare the index before rendering and admit writes as they arrive.
    pub fn one_shot(
        backend: Arc<dyn DocumentBackend>,
        cache: Arc<dyn RenderCache>,
        limits: WriterLimits,
        observer: Arc<dyn StoreObserver>,
        startup: Startup,
    ) -> Self {
        Self::start(
            backend,
            cache,
            limits,
            observer,
            Some(Preparation::OneShot(startup)),
            None,
        )
    }

    /// Start the writer. For a one-shot command, wait until the writer first
    /// waits for work or exits. This keeps the first offer from racing the
    /// writer's initial check of the pending queue.
    /// The writer sends on `idle` each time it waits without the pending lock.
    pub(crate) fn start(
        backend: Arc<dyn DocumentBackend>,
        cache: Arc<dyn RenderCache>,
        limits: WriterLimits,
        observer: Arc<dyn StoreObserver>,
        preparation: Option<Preparation>,
        idle: Option<Sender<()>>,
    ) -> Self {
        let (startup, one_shot) = match preparation {
            Some(Preparation::Serve(startup)) => (Some(startup), false),
            Some(Preparation::OneShot(startup)) => (Some(startup), true),
            None => (None, false),
        };
        let shared = Arc::new(Shared::new(
            limits.keys,
            limits.key_bytes,
            startup.is_some() && !one_shot,
        ));
        observer.state(shared.stats());
        if one_shot {
            initialize(
                startup.as_ref(),
                &shared,
                backend.as_ref(),
                observer.as_ref(),
            );
        }
        let pending = shared.clone();
        let sink = observer.clone();
        let storage = backend.clone();
        let initializing = startup.clone();
        let dispatch = tracing::dispatcher::get_default(Clone::clone);
        let (mut first_wait, started) = match one_shot {
            true => {
                let (send, receive) = mpsc::channel();
                (Some(send), Some(receive))
            }
            false => (None, None),
        };
        let worker = thread::Builder::new()
            .name("mokly-documents".into())
            .spawn(move || {
                tracing::dispatcher::with_default(&dispatch, || {
                    if !one_shot {
                        initialize(
                            initializing.as_ref(),
                            &pending,
                            storage.as_ref(),
                            sink.as_ref(),
                        );
                    }
                    let cancellation = initializing
                        .as_ref()
                        .filter(|_| one_shot)
                        .map(|startup| startup.identity.as_ref());
                    let mut waiting = || {
                        if let Some(signal) = first_wait.take() {
                            let _ = signal.send(());
                        }
                        if let Some(idle) = &idle {
                            let _ = idle.send(());
                        }
                    };
                    render_writer::run(
                        pending,
                        cache,
                        storage,
                        limits,
                        sink,
                        &mut waiting,
                        cancellation,
                    );
                })
            });
        let worker = worker.ok();
        if let (Some(_), Some(started)) = (&worker, started) {
            let _ = started.recv();
        }
        if worker.is_none() && shared.disable(observer.as_ref()) {
            observer.warning(StoreWarning::Directory);
        }
        Self {
            backend,
            limits,
            shared,
            observer,
            worker: Mutex::new(Worker {
                needs_release: one_shot && worker.is_some(),
                thread: worker,
            }),
            startup,
            one_shot,
        }
    }

    /// Drop pending writes, join the worker, and release any command leases.
    pub fn shutdown(&self) {
        self.stop();
        let release = {
            let mut worker = self
                .worker
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            worker.join();
            mem::take(&mut worker.needs_release)
        };
        if release && self.backend.finish().is_err() && self.shared.disable(self.observer.as_ref())
        {
            self.observer.warning(StoreWarning::Directory);
        }
    }

    /// Drain admitted writes and release any command leases.
    pub fn finish(&self) {
        self.drain();
        self.shutdown();
    }

    /// Finish admitted writes and join the worker while the command keeps its leases.
    pub fn drain(&self) {
        {
            let mut pending = self
                .shared
                .pending
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if pending.state == PendingState::Open {
                pending.state = PendingState::Draining;
                self.shared.emit(pending.stats, self.observer.as_ref());
            }
        }
        self.shared.admission.notify();
        self.worker
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .join();
        self.stop();
    }
}

#[tracing::instrument(name = "render.store.initialize", skip_all)]
fn initialize(
    startup: Option<&Startup>,
    shared: &Shared,
    backend: &dyn DocumentBackend,
    observer: &dyn StoreObserver,
) {
    let Some(startup) = startup else { return };
    startup.identity.prepare();
    let outcome = if startup.identity.cancelled() {
        ReadOutcome::Miss
    } else if startup.current().is_some() {
        backend.initialize()
    } else {
        ReadOutcome::Unavailable
    };
    let fault = match &outcome {
        ReadOutcome::Rejected(fault) | ReadOutcome::RejectedWithStoreFault(fault) => Some(*fault),
        _ => None,
    };
    if let Some(fault) = fault {
        observer.warning(StoreWarning::Entry(fault));
    }
    if matches!(
        outcome,
        ReadOutcome::Unavailable
            | ReadOutcome::HitWithStoreFault(_)
            | ReadOutcome::RejectedWithStoreFault(_)
    ) && shared.disable(observer)
    {
        observer.warning(StoreWarning::Directory);
    }
    let mut pending = shared
        .pending
        .lock()
        .unwrap_or_else(|error| error.into_inner());
    pending.stats.faults += usize::from(fault.is_some());
    shared.emit(pending.stats, observer);
}

#[cfg(test)]
#[path = "_tests_/render_writer_startup_tests.rs"]
mod render_writer_startup_tests;
