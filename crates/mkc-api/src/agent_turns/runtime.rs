//! Replica loops for projecting runner receipts and dispatching waiting work.

use std::future::{Future, pending};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use mkc_agent_sandboxes::turns::SandboxTurns;
use mkc_auth::runtime::Runtime;
use mkc_publications::build_worker::service::BuildShutdown;
use mkc_store_interface::error;
use mkc_store_interface::store::{Callback, Store};
use tokio::sync::Notify;
use tokio::task::spawn_blocking;
use tokio::time::sleep;

use crate::agent_runners::RunnerCommands;
use crate::api_transaction;
use crate::error::Result;

use super::projection::{apply, diagnostics};
use super::sandbox_stops::SandboxTurnActions;
use super::service::AgentTurnService;
use super::{dispatch, time_limits};

const RECEIPT_INTERVAL: Duration = Duration::from_secs(5);
const RECEIPT_BATCH_DELAY: Duration = Duration::from_millis(200);
const DISPATCH_INTERVAL: Duration = Duration::from_secs(2);
const TURN_LIMIT_INTERVAL: Duration = Duration::from_secs(60);

#[cfg(test)]
pub(crate) fn project_receipts(
    store: &dyn Store,
    runner: &[u8],
    at: DateTime<Utc>,
) -> error::Result<()> {
    project_batch(store, runner, at)?;
    Ok(())
}

fn project_batch(
    store: &dyn Store,
    runner: &[u8],
    at: DateTime<Utc>,
) -> error::Result<Option<apply::Batch>> {
    let mut batch = None;
    store.transaction(&mut Callback(&mut |queries| {
        batch = apply::batch(queries, runner, at)?;
        Ok(())
    }))?;
    Ok(batch)
}

/// Work run by each API replica that has the key ring.
pub(crate) trait TurnWorkers: Send + Sync {
    /// Stop before starting another batch or dispatch transaction after shutdown.
    fn run(&self, shutdown: BuildShutdown) -> Pin<Box<dyn Future<Output = ()> + Send + '_>>;
}

/// The turn worker loops and the transactional sandbox hooks.
pub(crate) struct TurnRuntime {
    pub(crate) workers: Arc<dyn TurnWorkers>,
    pub(crate) sandbox_turns: Arc<dyn SandboxTurns>,
}

pub(crate) fn compose(
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    turns: Arc<dyn AgentTurnService>,
    commands: Arc<dyn RunnerCommands>,
    receipt_wake: Arc<Notify>,
) -> TurnRuntime {
    let dispatch_wake = Arc::new(Notify::new());
    receipt_wake.notify_one();
    dispatch_wake.notify_one();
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
        sandbox_turns: Arc::new(SandboxTurnActions {
            dispatch_wake,
            commands,
        }),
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
                    Some(&self.receipt_wake),
                    self.passes.clone(),
                    Passes::project,
                    RECEIPT_INTERVAL,
                    Some(RECEIPT_BATCH_DELAY),
                ),
                run_loop(
                    &shutdown,
                    Some(&self.passes.dispatch_wake),
                    self.passes.clone(),
                    Passes::dispatch,
                    DISPATCH_INTERVAL,
                    None,
                ),
                run_loop(
                    &shutdown,
                    None,
                    self.passes.clone(),
                    Passes::time_limits,
                    TURN_LIMIT_INTERVAL,
                    None,
                ),
            );
        })
    }
}

async fn run_loop(
    shutdown: &BuildShutdown,
    wake: Option<&Notify>,
    passes: Arc<Passes>,
    pass: fn(&Passes, &BuildShutdown) -> Result<()>,
    interval: Duration,
    debounce: Option<Duration>,
) {
    while !shutdown.requested() {
        let woke = tokio::select! {
            () = shutdown.wait() => return,
            () = async {
                match wake {
                    Some(wake) => wake.notified().await,
                    None => pending().await,
                }
            } => true,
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
    dispatch_wake: Arc<Notify>,
}

impl Passes {
    fn time_limits(&self, shutdown: &BuildShutdown) -> Result<()> {
        if time_limits::run(
            self.store.as_ref(),
            self.runtime.as_ref(),
            self.turns.as_ref(),
            shutdown,
        )? {
            self.dispatch_wake.notify_one();
        }
        Ok(())
    }

    fn project(&self, shutdown: &BuildShutdown) -> Result<()> {
        let mut runners = Vec::new();
        self.store.read(&mut Callback(&mut |queries| {
            runners = queries.runners_with_pending_receipts()?;
            Ok(())
        }))?;
        for runner in runners {
            while !shutdown.requested() {
                let now = self.runtime.now();
                match project_batch(self.store.as_ref(), &runner.id, now) {
                    Ok(Some(batch)) => {
                        if batch.unknown_threads {
                            diagnostics::unknown_threads(&runner);
                        }
                        if batch.wake_dispatch {
                            self.dispatch_wake.notify_one();
                        }
                    }
                    Ok(None) => break,
                    Err(error) => {
                        diagnostics::failed(&runner, &error, "worker");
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
