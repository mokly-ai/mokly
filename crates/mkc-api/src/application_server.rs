//! API serving and worker lifetimes after composition completes.

use std::future::{Future, IntoFuture, pending};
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
use crate::connect::link::InternalScreenServer;
use crate::error::{ApiErrorResultExt, Result};
use crate::github_runtime::{GitHubWorkerLoop, WorkerLoop};
use crate::live::handler::{LiveHandler, LiveServer};
use crate::model_gateway::renewal::LoginRenewalLoop;
use crate::router::{RouterBuilder, RouterFactory};
use crate::sandbox_runtime::SandboxWorkerLoop;
use crate::scoped_tokens::revoke_loop;
use crate::session_titles::runtime::TitleWorkerLoop;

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
    pub(crate) fn build_router(&self, live: Arc<dyn LiveHandler>) -> Result<Router> {
        let builder: &dyn RouterBuilder = &RouterFactory {
            trusted_proxies: self.settings.trusted_proxies.clone(),
            dispatcher: self.dispatcher.clone(),
            upload: self.upload.clone(),
            live,
            link: self.link_listener.clone(),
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
                    internal.serve.await;
                    Ok(())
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
        let sandboxes = SandboxWorkerLoop {
            worker: self.sandbox_worker.clone(),
            shutdown: shutdown.clone(),
        };
        let sandboxes: &dyn WorkerLoop = &sandboxes;
        let turn_shutdown = shutdown.clone();
        let handoff = async {
            tokio::join!(builds.run(), sandboxes.run(), async {
                if let Some(workers) = &self.turn_workers {
                    workers.run(turn_shutdown).await;
                }
            });
        };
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
        let scoped_tokens = revoke_loop::compose(
            self.model_gateway
                .as_ref()
                .and_then(|model_gateway| model_gateway.scoped_token_revoker.clone()),
            Arc::new(TokioCheckClock),
            self.intervals.scoped_token_revoke,
        );
        let scoped_tokens: &dyn WorkerLoop = &scoped_tokens;
        let titles = TitleWorkerLoop {
            worker: self.titles.worker.clone(),
            wake: self.titles.wake.clone(),
            clock: Arc::new(TokioCheckClock),
            interval: self.intervals.session_titles,
        };
        let titles: &dyn WorkerLoop = &titles;
        let runner_commands = async {
            match &self.runner_wakes {
                Some(wakes) => wakes.dispatch(live.relay()).await,
                None => pending().await,
            }
        };
        let serving = async {
            let result = tokio::select! {
                result = servers => result,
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
                () = self.link_listener.maintain() => Ok(()),
                () = runner_commands => Ok(()),
            };
            live.shutdown();
            result
        };
        let close_links = async {
            self.link_listener.shut_down().await;
        };
        let drain = async {
            live.wait().await;
            if let Some(model_gateway) = &self.model_gateway {
                model_gateway.gateway.finish().await;
            }
        };
        serve_with_handoff(shutdown, signal, serving, handoff, close_links, drain).await
    }
}

/// Serve until `signal`, stop the builds and the branch sandbox jobs and close
/// the links while HTTP drains, and wait for their hand-off and the link closes.
/// Only then run `drain`, the stop work that needs the requests and the workers
/// to be gone, and return after it ends.
async fn serve_with_handoff(
    shutdown: BuildShutdown,
    signal: impl Future<Output = ()>,
    serving: impl Future<Output = Result<()>>,
    handoff: impl Future<Output = ()>,
    close_links: impl Future<Output = ()>,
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
    let links = async {
        shutdown.wait().await;
        close_links.await;
    };
    let (result, (), ()) = tokio::join!(serving, handoff, links);
    drain.await;
    result
}

#[cfg(test)]
#[path = "_tests_/application_server_tests.rs"]
mod tests;
