//! Postgres storage for the runner receiver's checkpoints and receipts.

use std::result;
use std::sync::Arc;

use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::store::Decision;
use runner_receiver::protocol::ids::{RunnerId, StreamId};
use runner_receiver::{
    CommandPreparation, IncomingEvent, RunnerState, RunnerStore, StoreError, StoreOutcome,
    StreamPosition, ThreadCommand, async_trait,
};

use crate::retry::{Backoff, Retry};
use crate::runtime::Runtime;
use crate::transaction::DatabaseAttempt;

use self::connection::RunnerPool;
use self::state::Receipt;

mod connection;
mod state;

/// A durable receiver store for runner IDs bound to an agent session.
pub struct PgRunnerStore {
    pool: RunnerPool,
    runtime: Arc<dyn Runtime>,
}

#[derive(Debug, thiserror::Error)]
enum TransitionError {
    #[error("[mkc-store-pg/runner] runner state changed during retry")]
    Changed,
    #[error("[mkc-store-pg/runner] missing runner state transition")]
    Missing,
}

struct Change<T> {
    outcome: T,
    write: Option<Write>,
}

struct Write {
    checkpoint: String,
    receipt: Option<Receipt>,
}

impl PgRunnerStore {
    /// Connect to the database after the agent session migrations have run.
    pub fn connect(database_url: &str, runtime: Arc<dyn Runtime>) -> Result<Self> {
        Ok(Self {
            pool: connection::open(database_url)?,
            runtime,
        })
    }

    async fn mutate<T: Send + 'static>(
        &self,
        runner: &RunnerId,
        advance: impl FnOnce(RunnerState) -> Result<Change<T>> + Send + 'static,
    ) -> result::Result<T, StoreError> {
        let pool = self.pool.clone();
        let runtime = self.runtime.clone();
        let runner = runner.clone();
        blocking("write runner checkpoint", move || {
            let mut connection = pool.get().context("acquire runner write connection")?;
            let key = runner.as_str().as_bytes();
            connection.with_runner_lock(key, |connection| {
                let mut advance = Some(advance);
                let mut applied: Option<(String, Change<T>)> = None;
                let retry: &dyn Retry = &Backoff {
                    runtime: runtime.as_ref(),
                };
                retry.execute(&mut DatabaseAttempt {
                    connection,
                    read_only: false,
                    work: &mut |connection| {
                        let before = state::lock(connection, key)?;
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
                        state::write(connection, key, &write.checkpoint, write.receipt.as_ref())?;
                        Ok(Decision::Commit)
                    },
                })?;
                applied
                    .map(|(_, change)| change.outcome)
                    .ok_or_else(|| Error::internal(TransitionError::Missing))
            })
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
        let runner = runner.clone();
        let stream = stream.clone();
        blocking("read runner checkpoint", move || {
            let mut connection = pool.get().context("acquire runner read connection")?;
            Ok(state::read(&mut connection.db, runner.as_str().as_bytes())?.position(&stream))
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
    if let Err(error) = &outcome {
        tracing::error!(operation, error = ?error, "runner store operation failed");
    }
    outcome.or(Err(StoreError))
}
