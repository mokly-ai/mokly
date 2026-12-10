//! Replica loops for projecting runner receipts and dispatching waiting work.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use mkc_agent_sandboxes::turns::SandboxTurns;
use mkc_auth::runtime::Runtime;
use mkc_publications::build_worker::service::BuildShutdown;
use mkc_store_interface::store::{Callback, Store};
use tokio::sync::Notify;
use tokio::task::spawn_blocking;
use tokio::time::sleep;
use uuid::Uuid;

use crate::api_transaction;
use crate::error::Result;

use super::dispatch;
use super::projection::apply;
use super::service::AgentTurnService;

const RECEIPT_INTERVAL: Duration = Duration::from_secs(5);
const RECEIPT_BATCH_DELAY: Duration = Duration::from_millis(200);
const DISPATCH_INTERVAL: Duration = Duration::from_secs(2);

/// Work run by each API replica that has the key ring.
pub(crate) trait TurnWorkers: Send + Sync {
    /// Stop before starting another batch or dispatch transaction after shutdown.
    fn run(&self, shutdown: BuildShutdown) -> Pin<Box<dyn Future<Output = ()> + Send + '_>>;
}

/// The two worker loops and the sandbox job completion hook.
pub(crate) struct TurnRuntime {
    pub(crate) workers: Arc<dyn TurnWorkers>,
    pub(crate) sandbox_turns: Arc<dyn SandboxTurns>,
}

pub(crate) fn compose(
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    turns: Arc<dyn AgentTurnService>,
    receipt_wake: Arc<Notify>,
) -> TurnRuntime {
    let dispatch_wake = Arc::new(DispatchWake(Notify::new()));
    receipt_wake.notify_one();
    dispatch_wake.0.notify_one();
    TurnRuntime {
        workers: Arc::new(Workers {
            receipt_wake,
            passes: Arc::new(Passes {
                store,
                runtime,
                turns,
                dispatch_wake: dispatch_wake.clone(),
            }),
        }),
        sandbox_turns: dispatch_wake,
    }
}

struct DispatchWake(Notify);

impl SandboxTurns for DispatchWake {
    fn sandbox_running(&self, _sandbox: Uuid) {
        self.0.notify_one();
    }
}

struct Workers {
    receipt_wake: Arc<Notify>,
    passes: Arc<Passes>,
}

impl TurnWorkers for Workers {
    fn run(&self, shutdown: BuildShutdown) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async move {
            tokio::join!(
                run_loop(
                    &shutdown,
                    &self.receipt_wake,
                    self.passes.clone(),
                    Passes::project,
                    RECEIPT_INTERVAL,
                    Some(RECEIPT_BATCH_DELAY),
                ),
                run_loop(
                    &shutdown,
                    &self.passes.dispatch_wake.0,
                    self.passes.clone(),
                    Passes::dispatch,
                    DISPATCH_INTERVAL,
                    None,
                ),
            );
        })
    }
}

async fn run_loop(
    shutdown: &BuildShutdown,
    wake: &Notify,
    passes: Arc<Passes>,
    pass: fn(&Passes, &BuildShutdown) -> Result<()>,
    interval: Duration,
    debounce: Option<Duration>,
) {
    while !shutdown.requested() {
        let woke = tokio::select! {
            () = shutdown.wait() => return,
            () = wake.notified() => true,
            () = sleep(interval) => false,
        };
        if woke && let Some(delay) = debounce {
            tokio::select! {
                () = shutdown.wait() => return,
                () = sleep(delay) => {}
            }
        }
        let work = passes.clone();
        let stop = shutdown.clone();
        if !matches!(spawn_blocking(move || pass(&work, &stop)).await, Ok(Ok(()))) {
            tracing::warn!("agent turns worker pass failed");
        }
    }
}

struct Passes {
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    turns: Arc<dyn AgentTurnService>,
    dispatch_wake: Arc<DispatchWake>,
}

impl Passes {
    fn project(&self, shutdown: &BuildShutdown) -> Result<()> {
        let mut runners = Vec::new();
        self.store.read(&mut Callback(&mut |queries| {
            runners = queries.runners_with_pending_receipts()?;
            Ok(())
        }))?;
        for runner in runners {
            while !shutdown.requested() {
                let now = self.runtime.now();
                match api_transaction::run(
                    self.store.as_ref(),
                    false,
                    "project the runner's pending receipts",
                    |queries| apply::batch(queries, &runner, now),
                ) {
                    Ok(Some(batch)) => {
                        if batch.unknown_threads {
                            tracing::warn!(sandbox_id = %batch.sandbox, "dropped receipt events from an unknown thread");
                        }
                        if batch.wake_dispatch {
                            self.dispatch_wake.0.notify_one();
                        }
                    }
                    Ok(None) => break,
                    Err(_) => {
                        tracing::warn!("runner receipt projection batch failed");
                        break;
                    }
                }
            }
        }
        Ok(())
    }

    fn dispatch(&self, shutdown: &BuildShutdown) -> Result<()> {
        let mut candidates = Vec::new();
        self.store.read(&mut Callback(&mut |queries| {
            candidates = queries.agent_dispatch_candidates(self.runtime.now())?;
            Ok(())
        }))?;
        for candidate in candidates {
            if shutdown.requested() {
                break;
            }
            let at = self.runtime.now();
            let id = self.runtime.id();
            let result = api_transaction::run(
                self.store.as_ref(),
                false,
                "dispatch the session's waiting messages",
                |queries| dispatch::start_waiting(queries, self.turns.as_ref(), candidate, at, id),
            );
            if result.is_err() {
                tracing::warn!(session_id = %candidate.session, "agent turn dispatch failed");
            }
        }
        Ok(())
    }
}
