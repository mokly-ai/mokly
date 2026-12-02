//! Command-owned writer startup, identity preparation, bootstrap, and join.

use std::sync::atomic::Ordering;
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::thread;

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

    /// Start the writer. The writer thread owns `idle` and sends on it each
    /// time that it waits for new work, so that it holds no pending lock.
    /// The sender drops when the thread cannot start or ends.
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
        let (worker, unavailable) = match worker {
            Ok(worker) => {
                if let Some(started) = started {
                    let _ = started.recv();
                }
                (Some(worker), false)
            }
            Err(_) => {
                observer.warning(StoreWarning::Directory);
                (None, true)
            }
        };
        if unavailable {
            shared.disabled.store(true, Ordering::Release);
        }
        Self {
            backend,
            limits,
            shared,
            observer,
            worker: Mutex::new(worker),
            startup,
            one_shot,
        }
    }

    /// Join the already stopped writer at its command lifetime boundary.
    pub fn shutdown(&self) {
        self.stop();
        self.join(false);
    }

    /// Finish admitted work before joining the writer and releasing command leases.
    pub fn finish(&self) {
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
        self.join(true);
    }

    fn join(&self, drained: bool) {
        let worker = self
            .worker
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take();
        if let Some(worker) = worker {
            let _ = worker.join();
            if drained {
                self.stop();
            }
            if self.one_shot
                && self.backend.finish().is_err()
                && !self.shared.disabled.swap(true, Ordering::AcqRel)
            {
                self.observer.warning(StoreWarning::Directory);
            }
        }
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
    ) && !shared.disabled.swap(true, Ordering::AcqRel)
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
