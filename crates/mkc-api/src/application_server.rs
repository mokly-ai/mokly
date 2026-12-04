//! API serving and worker lifetimes after composition completes.

use std::future::{Future, IntoFuture};
use std::io;
use std::net::SocketAddr;
use std::pin::Pin;
use std::sync::Arc;

use axum::Router;
use mkc_publications::build_worker::service::BuildShutdown;
use tokio::net::TcpListener;

use crate::application::{ApiApplication, Application};
use crate::billing_runtime::{BillingWorkerLoop, SeatWorkerLoop};
use crate::build_runtime::{BuildReconciliationLoop, BuildWorkerLoop};
use crate::check_runtime::{CheckWorkerLoop, TokioCheckClock};
use crate::error::{ApiErrorResultExt, Result};
use crate::github_runtime::{GitHubWorkerLoop, WorkerLoop};
use crate::router::{RouterBuilder, RouterFactory};

impl Application for ApiApplication {
    fn serve(&self) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>> {
        Box::pin(async {
            let router = self.build_router()?;
            let listener = TcpListener::bind(self.settings.bind)
                .await
                .context("bind API listener")?;
            self.serve_router(listener, router).await
        })
    }

    fn serve_on(
        &self,
        listener: TcpListener,
    ) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>> {
        Box::pin(async move {
            let router = self.build_router()?;
            self.serve_router(listener, router).await
        })
    }
}

impl ApiApplication {
    pub(crate) fn build_router(&self) -> Result<Router> {
        let builder: &dyn RouterBuilder = &RouterFactory {
            trusted_proxies: self.settings.trusted_proxies.clone(),
            dispatcher: self.dispatcher.clone(),
            upload: self.upload.clone(),
            origins: self.origins.clone(),
            billing_configured: self.settings.billing.is_some(),
        };
        builder.build()
    }

    async fn serve_router(&self, listener: TcpListener, router: Router) -> Result<()> {
        tracing::info!(address = %listener.local_addr().context("read listener address")?, "API listening");
        let shutdown = BuildShutdown::default();
        let on_signal = shutdown.clone();
        let server = axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(async move { on_signal.wait().await });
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
        let serving = async {
            tokio::select! {
                result = server.into_future() => result.context("serve API"),
                () = worker.run() => Ok(()),
                () = reconciliation.run() => Ok(()),
                () = check_worker.run() => Ok(()),
                () = billing_worker.run() => Ok(()),
                () = overage_worker.run() => Ok(()),
                () = seat_worker.run() => Ok(()),
            }
        };
        serve_with_handoff(shutdown, wait_for_signal(), serving, builds.run()).await
    }
}

async fn serve_with_handoff(
    shutdown: BuildShutdown,
    signal: impl Future<Output = io::Result<()>>,
    serving: impl Future<Output = Result<()>>,
    builds: impl Future<Output = ()>,
) -> Result<()> {
    let serving = async {
        tokio::pin!(serving);
        let result = tokio::select! {
            biased;
            signal = signal => {
                if let Err(error) = signal {
                    tracing::error!(?error, "shutdown signal failed");
                }
                shutdown.request();
                serving.await
            }
            result = &mut serving => result,
        };
        shutdown.request();
        result
    };
    let (result, ()) = tokio::join!(serving, builds);
    result
}

#[cfg(unix)]
async fn wait_for_signal() -> io::Result<()> {
    let mut terminate = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    tokio::select! {
        result = tokio::signal::ctrl_c() => result,
        _ = terminate.recv() => Ok(()),
    }
}

#[cfg(not(unix))]
async fn wait_for_signal() -> io::Result<()> {
    tokio::signal::ctrl_c().await
}

#[cfg(test)]
#[path = "_tests_/application_server_tests.rs"]
mod tests;
