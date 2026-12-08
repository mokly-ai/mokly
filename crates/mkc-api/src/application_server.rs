//! API serving and worker lifetimes after composition completes.

use std::future::{Future, IntoFuture};
use std::net::SocketAddr;
use std::pin::Pin;
use std::sync::Arc;

use axum::Router;
use mkc_publications::build_worker::service::BuildShutdown;
use tokio::net::TcpListener;

use crate::application::{ApiApplication, Application};
use crate::application_shutdown::shutdown_signal;
use crate::billing_runtime::{BillingWorkerLoop, OverageVerificationLoop, SeatWorkerLoop};
use crate::build_runtime::{BuildReconciliationLoop, BuildWorkerLoop};
use crate::check_runtime::{CheckWorkerLoop, TokioCheckClock};
use crate::error::{ApiErrorResultExt, Result};
use crate::github_runtime::{GitHubWorkerLoop, WorkerLoop};
use crate::live::handler::{LiveHandler, LiveServer};
use crate::model_gateway::renewal::LoginRenewalLoop;
use crate::router::{RouterBuilder, RouterFactory};
use crate::scoped_tokens::revoke_loop::ScopedTokenRevokeLoop;
use crate::session_titles::runtime::TitleWorkerLoop;

impl Application for ApiApplication {
    fn serve(&self) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>> {
        Box::pin(async {
            let live = self.live.start(&self.settings.database_url)?;
            let router = self.build_router(live.clone())?;
            let listener = TcpListener::bind(self.settings.bind)
                .await
                .context("bind API listener")?;
            self.serve_router(listener, router, live, Box::pin(shutdown_signal()))
                .await
        })
    }

    fn serve_on(
        &self,
        listener: TcpListener,
    ) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>> {
        self.serve_on_until(listener, Box::pin(shutdown_signal()))
    }

    fn serve_on_until(
        &self,
        listener: TcpListener,
        shutdown: Pin<Box<dyn Future<Output = ()> + Send>>,
    ) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>> {
        Box::pin(async move {
            let live = self.live.start(&self.settings.database_url)?;
            let router = self.build_router(live.clone())?;
            self.serve_router(listener, router, live, shutdown).await
        })
    }
}

impl ApiApplication {
    pub(crate) fn build_router(&self, live: Arc<dyn LiveHandler>) -> Result<Router> {
        let builder: &dyn RouterBuilder = &RouterFactory {
            trusted_proxies: self.settings.trusted_proxies.clone(),
            dispatcher: self.dispatcher.clone(),
            upload: self.upload.clone(),
            live,
            origins: self.origins.clone(),
            billing_configured: self.settings.billing.is_some(),
        };
        let router = builder.build()?;
        Ok(match &self.model_gateway {
            Some(model_gateway) => router.merge(model_gateway.router()),
            None => router,
        })
    }

    async fn serve_router(
        &self,
        listener: TcpListener,
        router: Router,
        live: Arc<LiveServer>,
        signal: Pin<Box<dyn Future<Output = ()> + Send>>,
    ) -> Result<()> {
        tracing::info!(address = %listener.local_addr().context("read listener address")?, "API listening");
        let shutdown = BuildShutdown::default();
        let on_signal = shutdown.clone();
        let live_on_shutdown = live.clone();
        let server = axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(async move {
            on_signal.wait().await;
            live_on_shutdown.shutdown();
        });
        let worker = GitHubWorkerLoop {
            worker: self.github_worker.clone(),
            interval: self.intervals.github_delivery,
        };
        let worker: &dyn WorkerLoop = &worker;
        let billing_worker = BillingWorkerLoop {
            worker: self.billing_worker.clone(),
            interval: self.intervals.billing_delivery,
        };
        let billing_worker: &dyn WorkerLoop = &billing_worker;
        let overage_worker = BillingWorkerLoop {
            worker: self.overage_worker.clone(),
            interval: self.intervals.billing_delivery,
        };
        let overage_worker: &dyn WorkerLoop = &overage_worker;
        let overage_verifier = OverageVerificationLoop {
            worker: self.overage_verifier.clone(),
        };
        let overage_verifier: &dyn WorkerLoop = &overage_verifier;
        let seat_worker = SeatWorkerLoop {
            worker: self.seat_worker.clone(),
        };
        let seat_worker: &dyn WorkerLoop = &seat_worker;
        let check_worker = CheckWorkerLoop {
            worker: self.check_worker.clone(),
            clock: Arc::new(TokioCheckClock),
            interval: self.intervals.check_delivery,
        };
        let check_worker: &dyn WorkerLoop = &check_worker;
        let builds = BuildWorkerLoop {
            worker: self.build_worker.clone(),
            clock: Arc::new(TokioCheckClock),
            interval: self.intervals.build_claim,
            shutdown: shutdown.clone(),
        };
        let builds: &dyn WorkerLoop = &builds;
        let reconciliation = BuildReconciliationLoop {
            reconciler: self.build_reconciler.clone(),
            clock: Arc::new(TokioCheckClock),
        };
        let reconciliation: &dyn WorkerLoop = &reconciliation;
        let renewal = LoginRenewalLoop {
            gateway: self
                .model_gateway
                .as_ref()
                .map(|model_gateway| model_gateway.gateway.clone()),
        };
        let renewal: &dyn WorkerLoop = &renewal;
        let scoped_tokens = ScopedTokenRevokeLoop {
            revoker: self
                .model_gateway
                .as_ref()
                .and_then(|model_gateway| model_gateway.scoped_token_revoker.clone()),
            interval: self.intervals.scoped_token_revoke,
        };
        let scoped_tokens: &dyn WorkerLoop = &scoped_tokens;
        let titles = TitleWorkerLoop {
            worker: self.titles.worker.clone(),
            wake: self.titles.wake.clone(),
            clock: Arc::new(TokioCheckClock),
            interval: self.intervals.session_titles,
        };
        let titles: &dyn WorkerLoop = &titles;
        let serving = async {
            let result = tokio::select! {
                result = server.into_future() => result.context("serve API"),
                () = worker.run() => Ok(()),
                () = reconciliation.run() => Ok(()),
                () = check_worker.run() => Ok(()),
                () = billing_worker.run() => Ok(()),
                () = overage_worker.run() => Ok(()),
                () = overage_verifier.run() => Ok(()),
                () = seat_worker.run() => Ok(()),
                () = renewal.run() => Ok(()),
                () = scoped_tokens.run() => Ok(()),
                () = titles.run() => Ok(()),
            };
            live.shutdown();
            result
        };
        let drain = async {
            live.wait().await;
            if let Some(model_gateway) = &self.model_gateway {
                model_gateway.gateway.finish().await;
            }
        };
        serve_with_handoff(shutdown, signal, serving, builds.run(), drain).await
    }
}

/// Serve until `signal`, stop the builds while HTTP drains, and wait for the
/// build hand-off. Only then run `drain`, the stop work that needs the
/// requests and the workers to be gone, and return after it ends.
async fn serve_with_handoff(
    shutdown: BuildShutdown,
    signal: impl Future<Output = ()>,
    serving: impl Future<Output = Result<()>>,
    builds: impl Future<Output = ()>,
    drain: impl Future<Output = ()>,
) -> Result<()> {
    let serving = async {
        tokio::pin!(serving);
        let result = tokio::select! {
            biased;
            () = signal => {
                shutdown.request();
                serving.await
            }
            result = &mut serving => result,
        };
        shutdown.request();
        result
    };
    let (result, ()) = tokio::join!(serving, builds);
    drain.await;
    result
}

#[cfg(test)]
#[path = "_tests_/application_server_tests.rs"]
mod tests;
