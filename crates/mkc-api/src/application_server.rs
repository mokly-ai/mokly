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
use crate::billing_runtime::{BillingWorkerLoop, SeatWorkerLoop};
use crate::build_runtime::{BuildReconciliationLoop, BuildWorkerLoop};
use crate::check_runtime::{CheckWorkerLoop, TokioCheckClock};
use crate::connect::link::InternalScreenServer;
use crate::error::{ApiErrorResultExt, Result};
use crate::github_runtime::{GitHubWorkerLoop, WorkerLoop};
use crate::live::handler::{LiveHandler, LiveServer};
use crate::router::{RouterBuilder, RouterFactory};

impl Application for ApiApplication {
    fn serve(&self) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>> {
        Box::pin(async {
            let listener = TcpListener::bind(self.settings.bind)
                .await
                .context("bind API listener")?;
            self.serve_on(listener).await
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
            let internal = self
                .link_listener
                .bind_internal(self.settings.connect.internal_address)
                .await
                .context("bind connect internal listener")?;
            self.serve_router(listener, router, live, internal, shutdown)
                .await
        })
    }
}

impl ApiApplication {
    fn build_router(&self, live: Arc<dyn LiveHandler>) -> Result<Router> {
        let builder: &dyn RouterBuilder = &RouterFactory {
            trusted_proxies: self.settings.trusted_proxies.clone(),
            dispatcher: self.dispatcher.clone(),
            upload: self.upload.clone(),
            live,
            origins: self.origins.clone(),
            billing_configured: self.settings.billing.is_some(),
        };
        builder.build()
    }

    async fn serve_router(
        &self,
        listener: TcpListener,
        router: Router,
        live: Arc<LiveServer>,
        internal: InternalScreenServer,
        signal: Pin<Box<dyn Future<Output = ()> + Send>>,
    ) -> Result<()> {
        tracing::info!(address = %listener.local_addr().context("read listener address")?, "API listening");
        tracing::info!(address = %internal.address, "connect internal listener bound");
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
        let servers = async {
            tokio::try_join!(
                async { server.into_future().await.context("serve API") },
                async {
                    internal
                        .serve
                        .await
                        .context("serve connect internal listener")
                },
            )?;
            Ok(())
        };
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
            let result = tokio::select! {
                result = servers => result,
                () = worker.run() => Ok(()),
                () = reconciliation.run() => Ok(()),
                () = check_worker.run() => Ok(()),
                () = billing_worker.run() => Ok(()),
                () = seat_worker.run() => Ok(()),
                () = self.link_listener.maintain() => Ok(()),
            };
            live.shutdown();
            result
        };
        let result = serve_with_handoff(shutdown, signal, serving, builds.run(), async {
            self.link_listener.shut_down().await;
        })
        .await;
        live.wait().await;
        result
    }
}

async fn serve_with_handoff(
    shutdown: BuildShutdown,
    signal: impl Future<Output = ()>,
    serving: impl Future<Output = Result<()>>,
    builds: impl Future<Output = ()>,
    close_links: impl Future<Output = ()>,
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
    let links = async {
        shutdown.wait().await;
        close_links.await;
    };
    let (result, (), ()) = tokio::join!(serving, builds, links);
    result
}

#[cfg(test)]
#[path = "_tests_/application_server_tests.rs"]
mod tests;
