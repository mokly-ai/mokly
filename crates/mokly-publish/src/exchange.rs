//! Plan, bounded concurrent Blobs, Complete and one whole-command re-plan.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use async_trait::async_trait;
use bytes::Bytes;
use futures_util::{StreamExt, stream};
use tracing::Instrument;

use crate::accounting::{Receipt, count, progress};
use crate::blob_body;
use crate::completion::{Completion, rejection};
use crate::error::{Error, Result};
use crate::http::{Encoding, Http, Request, Step};
use crate::plan::Plan;
use crate::retry::Requests;
use crate::runtime::{Cancellation, Clock, Reporter};
use crate::settings::{Settings, Token};
use crate::snapshot::Prepared;

/// Upload a fully validated snapshot. No filesystem or Git work happens here.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ExchangeMock))]
#[async_trait]
pub trait Exchange: Send + Sync {
    /// Publish one frozen output and return whole-command accounting.
    async fn publish(
        &self,
        prepared: &Prepared,
        settings: &Settings,
        cancellation: &dyn Cancellation,
    ) -> Result<Receipt>;
}

/// Obtain a replacement credential before the exchange uses its one fresh Plan.
#[async_trait]
pub trait RefreshToken<E>: Send + Sync {
    /// Refresh the credential while preserving any failure owned by the caller.
    async fn refresh(&self, cancellation: &dyn Cancellation) -> std::result::Result<Token, E>;
}

/// Exchange coordinator, consumed through dyn Exchange.
pub struct Client {
    /// One-attempt HTTP boundary, without retries or redirects.
    pub http: Arc<dyn Http>,
    /// Clock, backoff waits and random jitter.
    pub clock: Arc<dyn Clock>,
    /// Safe per-round accounting observer.
    pub reporter: Arc<dyn Reporter>,
}

#[async_trait]
impl Exchange for Client {
    async fn publish(
        &self,
        prepared: &Prepared,
        settings: &Settings,
        cancellation: &dyn Cancellation,
    ) -> Result<Receipt> {
        self.publish_with_refresh(prepared, settings, cancellation, None)
            .await
    }
}

impl Client {
    /// Publish with optional credential refresh on the first round's authorization failure.
    pub async fn publish_with_refresh<E: From<Error>>(
        &self,
        prepared: &Prepared,
        settings: &Settings,
        cancellation: &dyn Cancellation,
        refresh: Option<&dyn RefreshToken<E>>,
    ) -> std::result::Result<Receipt, E> {
        let mut settings = settings.clone();
        let mut uploaded = prepared.archived_digests();
        for round in 0..2 {
            self.reporter.round(round);
            let requests = Requests {
                http: self.http.as_ref(),
                clock: self.clock.as_ref(),
                settings: &settings,
                cancellation,
            };
            let result = self.round(&requests, prepared, round, &mut uploaded).await;
            match result {
                Ok(completion) => {
                    let uploaded = count(prepared, &uploaded);
                    return Ok(Receipt {
                        completion,
                        uploaded,
                        unchanged: prepared.ownership.files.len() - uploaded,
                    });
                }
                Err(Error::Replan) if round == 0 => tracing::debug!("re-planning catalogue upload"),
                Err(Error::Unauthorized) if round == 0 => {
                    let Some(refresh) = refresh else {
                        return Err(Error::Unauthorized.into());
                    };
                    settings.token = refresh.refresh(cancellation).await?;
                }
                Err(Error::Replan) => return Err(Error::Failed.into()),
                Err(error) => return Err(error.into()),
            }
        }
        Err(Error::Failed.into())
    }

    async fn round(
        &self,
        requests: &Requests<'_>,
        prepared: &Prepared,
        round: usize,
        uploaded: &mut BTreeSet<String>,
    ) -> Result<Completion> {
        let request = Request {
            step: Step::Plan,
            url: requests.settings.endpoint.clone(),
            body: prepared.archive.clone(),
            encoding: Encoding::Identity,
            timeout: Duration::from_secs(120),
        };
        let plan = {
            let span = tracing::info_span!("upload.plan", status = "error");
            let response = requests
                .send(&request, None, None)
                .instrument(span.clone())
                .await?;
            if response.status != 200 {
                rejection(response.status)?;
            }
            let plan = Plan::parse(&response, requests.settings, &prepared.digests())?;
            span.record("status", "ok");
            plan
        };
        let attempted: Vec<_> = plan
            .missing
            .iter()
            .map(|_| Arc::new(AtomicBool::new(false)))
            .collect();
        let result = {
            let span = tracing::info_span!("upload.blobs", status = "error");
            let result = self
                .blobs(requests, prepared, &plan, round, &attempted)
                .instrument(span.clone())
                .await;
            if result.is_ok() {
                span.record("status", "ok");
            }
            result
        };
        uploaded.extend(
            plan.missing
                .iter()
                .zip(&attempted)
                .filter(|(_, attempted)| attempted.load(Ordering::SeqCst))
                .map(|(digest, _)| digest.clone()),
        );
        result?;
        let request = Request {
            step: Step::Complete,
            url: plan.complete_url.clone(),
            body: Bytes::new(),
            encoding: Encoding::Identity,
            timeout: Duration::from_secs(120),
        };
        let span = tracing::info_span!("upload.complete", status = "error");
        let response = requests
            .send(&request, Some(plan.expires_at), None)
            .instrument(span.clone())
            .await?;
        let completion = Completion::parse(&response, &requests.settings.token)?;
        span.record("status", "ok");
        Ok(completion)
    }

    async fn blobs(
        &self,
        requests: &Requests<'_>,
        prepared: &Prepared,
        plan: &Plan,
        round: usize,
        attempted: &[Arc<AtomicBool>],
    ) -> Result<()> {
        if plan.missing.is_empty() {
            return Ok(());
        }
        let mut counts = BTreeMap::<&str, usize>::new();
        for entry in &prepared.ownership.files {
            *counts.entry(&entry.sha256).or_default() += 1;
        }
        let mut progress = progress(prepared, &plan.missing, round);
        self.reporter.progress(&progress);
        let mut completed = prepared.archived_digests();
        let jobs = stream::iter(
            plan.missing
                .iter()
                .cloned()
                .zip(attempted.iter().cloned())
                .collect::<Vec<_>>(),
        )
        .map(|(digest, attempted)| async move {
            let url = plan.blob_target(&digest, requests.settings)?;
            let blob = prepared.blob(&digest)?;
            let (body, encoding) =
                blob_body::prepare(blob, plan.blob_encoding, requests.cancellation).await?;
            let request = Request {
                step: Step::Blob,
                url,
                body,
                encoding,
                timeout: Duration::from_secs(120),
            };
            let response = requests
                .send(&request, Some(plan.expires_at), Some(attempted.as_ref()))
                .await?;
            match response.status {
                200..=299 => Ok(digest),
                410 => Err(Error::Replan),
                status => {
                    rejection(status)?;
                    Err(Error::Failed)
                }
            }
        })
        .buffer_unordered(usize::from(requests.settings.concurrency));
        tokio::pin!(jobs);
        while let Some(result) = jobs.next().await {
            let digest = result?;
            if completed.insert(digest.clone()) {
                progress.completed += counts.get(digest.as_str()).copied().unwrap_or(0);
            }
            self.reporter.progress(&progress);
        }
        Ok(())
    }
}
