//! The runner stores over the shared pool, and the receiver store of one sandbox record.

use std::result;
use std::sync::Arc;

use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::store::Decision;
use runner_receiver::protocol::ids::{RunnerId, StreamId};
use runner_receiver::{
    CommandPreparation, IncomingEvent, RunnerState, RunnerStore, StoreError, StoreOutcome,
    StreamPosition, ThreadCommand, async_trait,
};
use uuid::Uuid;

use crate::connection::PgPool;
use crate::retry::{Backoff, Retry};
use crate::runtime::Runtime;
use crate::store_error::log_and_convert;
use crate::transaction::{DatabaseAttempt, Mode};

use super::RunnerStores;
use super::state::{self, Receipt, Write};

/// The runner stores of the shared pool.
pub(crate) struct PgRunnerStores {
    /// The pool of the platform store.
    pub(crate) pool: PgPool,
    /// Injected retry sleep and entropy source.
    pub(crate) runtime: Arc<dyn Runtime>,
}

impl RunnerStores for PgRunnerStores {
    fn bind(&self, sandbox: Uuid) -> Arc<dyn RunnerStore> {
        Arc::new(PgRunnerStore {
            pool: self.pool.clone(),
            runtime: self.runtime.clone(),
            sandbox,
        })
    }
}

/// A durable receiver store for the runners of one sandbox record.
struct PgRunnerStore {
    pool: PgPool,
    runtime: Arc<dyn Runtime>,
    sandbox: Uuid,
}

#[derive(Debug, thiserror::Error)]
enum TransitionError {
    #[error("[mkc-store-pg/runner] runner state changed during retry")]
    Changed,
    #[error("[mkc-store-pg/runner] missing runner state transition")]
    Missing,
}

/// The outcome of a transition, with the write that commits it, or none for a rollback.
struct Change<T> {
    outcome: T,
    write: Option<Write>,
}

impl PgRunnerStore {
    async fn mutate<T: Send + 'static>(
        &self,
        runner: &RunnerId,
        advance: impl FnOnce(RunnerState) -> Result<Change<T>> + Send + 'static,
    ) -> result::Result<T, StoreError> {
        let pool = self.pool.clone();
        let runtime = self.runtime.clone();
        let sandbox = self.sandbox;
        let runner = runner.clone();
        blocking("write runner checkpoint", move || {
            let mut connection = pool.get().context("acquire runner write connection")?;
            let key = runner.as_str().as_bytes();
            let mut advance = Some(advance);
            let mut applied: Option<(String, Change<T>)> = None;
            let retry: &dyn Retry = &Backoff {
                runtime: runtime.as_ref(),
            };
            retry.execute(&mut DatabaseAttempt {
                connection: &mut connection,
                mode: Mode::ReadCommitted,
                work: &mut |connection| {
                    let before = state::lock(connection, sandbox, key)?;
                    let (_, change) = match &applied {
                        Some((initial, _)) if *initial != before => {
                            return Err(Error::internal(TransitionError::Changed));
                        }
                        Some(applied) => applied,
                        None => {
                            let advance = advance
                                .take()
                                .ok_or_else(|| Error::internal(TransitionError::Missing))?;
                            let change = advance(state::decode(&before)?)?;
                            applied.insert((before, change))
                        }
                    };
                    let Some(write) = &change.write else {
                        return Ok(Decision::Rollback);
                    };
                    state::write(connection, sandbox, key, write)?;
                    Ok(Decision::Commit)
                },
            })?;
            applied
                .map(|(_, change)| change.outcome)
                .ok_or_else(|| Error::internal(TransitionError::Missing))
        })
        .await
    }
}

#[async_trait]
impl RunnerStore for PgRunnerStore {
    async fn load_stream(
        &self,
        runner: &RunnerId,
        stream: &StreamId,
    ) -> result::Result<StreamPosition, StoreError> {
        let pool = self.pool.clone();
        let sandbox = self.sandbox;
        let runner = runner.clone();
        let stream = stream.clone();
        blocking("read runner checkpoint", move || {
            let mut connection = pool.get().context("acquire runner read connection")?;
            Ok(
                state::read(&mut connection, sandbox, runner.as_str().as_bytes())?
                    .position(&stream),
            )
        })
        .await
    }

    async fn prepare_command(
        &self,
        runner: &RunnerId,
        stream: &StreamId,
        command: &ThreadCommand,
    ) -> result::Result<CommandPreparation, StoreError> {
        let stream = stream.clone();
        let command = command.clone();
        self.mutate(runner, move |mut state| {
            let outcome = state.prepare_command(&stream, &command);
            let write = if command.register_turn.is_some()
                && !command.check_turn_only
                && matches!(outcome, CommandPreparation::Ready { .. })
            {
                Some(Write {
                    checkpoint: state::encode(&state)?,
                    receipt: None,
                    ended_turn: None,
                })
            } else {
                None
            };
            Ok(Change { outcome, write })
        })
        .await
    }

    async fn store_event(
        &self,
        runner: &RunnerId,
        event: IncomingEvent,
    ) -> result::Result<StoreOutcome, StoreError> {
        self.mutate(runner, move |mut state| {
            let outcome = state.apply(event).context("apply runner event")?;
            let write = match &outcome {
                StoreOutcome::Stored { receipt, .. } => Some(Write {
                    checkpoint: state::encode(&state)?,
                    receipt: Some(Receipt::encode(receipt)?),
                    ended_turn: receipt
                        .delivery
                        .as_ref()
                        .and_then(|delivery| delivery.ended_turn.as_ref())
                        .map(|turn| turn.turn_id.as_str().to_owned()),
                }),
                StoreOutcome::Duplicate(_) | StoreOutcome::Gap(_) => None,
            };
            Ok(Change { outcome, write })
        })
        .await
    }
}

async fn blocking<T: Send + 'static>(
    operation: &'static str,
    work: impl FnOnce() -> Result<T> + Send + 'static,
) -> result::Result<T, StoreError> {
    let outcome = tokio::task::spawn_blocking(work)
        .await
        .context("join runner store worker")
        .and_then(|result| result);
    log_and_convert(operation, outcome, StoreError)
}
