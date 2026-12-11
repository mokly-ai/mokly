//! Publish all payloads from one hub tick in one transaction.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use mkc_live_interface::error::{Error, ErrorResultExt, Result};
use mkc_live_interface::relay::TickBatch;
use tokio::sync::mpsc;
use tokio::time::Instant;
use tokio_postgres::{Client, Config, NoTls};

use crate::backoff::Backoff;
use crate::payload::{RELAY_CHANNEL, encode, encode_gaps};
use crate::pending_gaps::{PendingGaps, tick_projects};
use crate::publications::{PendingPublications, Publication};
use crate::relay::{Failure, PgConnection};

const NOTIFY_BATCH: &str = "
    SELECT pg_catalog.pg_notify($1, payload)
    FROM pg_catalog.unnest($2::text[]) WITH ORDINALITY AS batch(payload, position)
    ORDER BY position
";

type Connector<'a> =
    dyn Fn() -> Pin<Box<dyn Future<Output = Result<Sender>> + Send + 'a>> + Sync + 'a;

pub(super) struct Sender {
    client: Client,
    connection: PgConnection,
}

impl Sender {
    async fn connect(config: &Config) -> Result<Self> {
        let (client, connection) = config.connect(NoTls).await.context("connect live sender")?;
        Ok(Self { client, connection })
    }

    pub(super) async fn run(
        config: Config,
        batches: mpsc::Receiver<TickBatch>,
        gaps: Arc<PendingGaps>,
        pending: Arc<PendingPublications>,
    ) {
        run_sender(batches, &gaps, &pending, &|| {
            Box::pin(Self::connect(&config))
        })
        .await;
    }

    async fn publish(&mut self, payloads: &[String]) -> Result<()> {
        tokio::select! {
            biased;
            result = notify(&mut self.client, payloads) => result,
            result = &mut self.connection => {
                result.context("drive live sender")?;
                Err(Error::internal(Failure::SenderClosed))
            }
        }
    }
}

/// Drain ticks during backoff and reconnect when a tick reaches the deadline.
pub(super) async fn run_sender(
    mut batches: mpsc::Receiver<TickBatch>,
    gaps: &PendingGaps,
    pending: &PendingPublications,
    connect: &Connector<'_>,
) {
    let mut sender = None;
    let mut backoff = Backoff::default();
    let mut next_attempt = None;
    let mut dropped_ticks = 0_u64;
    while let Some(publication) = pending.recv(&mut batches).await {
        let batch = match publication {
            Publication::Tick(batch) => batch,
            Publication::Final(final_publication) => {
                let batch = final_publication.departures;
                let result = async {
                    if tick_projects(&batch).next().is_none() {
                        return Ok(());
                    }
                    let payloads = encode_batch(gaps, batch)?;
                    send_tick(&mut sender, connect, gaps, payloads).await
                }
                .await;
                let _ = final_publication.completed.send(result);
                return;
            }
        };
        if next_attempt.is_some_and(|at| Instant::now() < at) {
            gaps.extend(tick_projects(&batch));
            dropped_ticks = dropped_ticks.saturating_add(1);
            continue;
        }
        let projects = tick_projects(&batch).collect::<Vec<_>>();
        let payloads = match encode_batch(gaps, batch) {
            Ok(payloads) => payloads,
            Err(error) => {
                gaps.extend(projects);
                tracing::warn!(%error, "live relay could not encode a tick");
                continue;
            }
        };
        match send_tick(&mut sender, connect, gaps, payloads).await {
            Ok(()) => {
                if dropped_ticks != 0 {
                    tracing::info!(dropped_ticks, "live sender reconnected");
                    dropped_ticks = 0;
                }
                next_attempt = None;
                backoff = Backoff::default();
            }
            Err(error) => {
                gaps.extend(projects);
                if dropped_ticks == 0 {
                    tracing::warn!(%error, "live sender lost its connection");
                } else {
                    tracing::info!(%error, "live sender could not reconnect");
                }
                dropped_ticks = dropped_ticks.saturating_add(1);
                next_attempt = Some(Instant::now() + backoff.next_delay());
            }
        }
    }
}

fn encode_batch(gaps: &PendingGaps, batch: TickBatch) -> Result<Vec<String>> {
    let encoded = encode(batch)?;
    if let Some((project, update_bytes)) = encoded.largest_dropped_update {
        tracing::warn!(%project, update_bytes, "live relay dropped oversized updates from a tick");
    }
    gaps.extend(encoded.dropped_projects);
    Ok(encoded.payloads)
}

async fn send_tick(
    sender: &mut Option<Sender>,
    connect: &Connector<'_>,
    gaps: &PendingGaps,
    payloads: Vec<String>,
) -> Result<()> {
    let mut connection = match sender.take() {
        Some(connection) => connection,
        None => connect().await?,
    };
    let pending = gaps.take();
    let result = async {
        let mut notifications = encode_gaps(&pending)?;
        notifications.extend(payloads);
        connection.publish(&notifications).await
    }
    .await;
    if let Err(error) = result {
        gaps.extend(pending);
        return Err(error);
    }
    *sender = Some(connection);
    Ok(())
}

async fn notify(client: &mut Client, payloads: &[String]) -> Result<()> {
    let transaction = client
        .transaction()
        .await
        .context("begin live relay tick")?;
    transaction
        .execute(NOTIFY_BATCH, &[&RELAY_CHANNEL, &payloads])
        .await
        .context("notify live events")?;
    transaction.commit().await.context("commit live relay tick")
}
