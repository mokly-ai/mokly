//! Reservation and client shutdown for the second loopback listener.

use std::io;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use axum::Router;
use tokio::sync::{broadcast, watch};

use crate::application::{Application, HttpApplication};
use crate::error::{Result, ServerError};
use crate::live_routes;
use crate::runtime::{BoundServer, TokioServer};
use crate::shutdown::FixedLifecycle;

/// A reserved listener owned by an admitted publication until its server takes it.
pub struct LivePort {
    main: u16,
    port: u16,
    listener: Mutex<Option<Box<dyn BoundServer>>>,
}

impl LivePort {
    /// Start the port search after the actual main listener, or use port 0 again.
    pub fn reserve(main: u16, automatic: bool) -> Result<Arc<Self>> {
        let start = if automatic {
            0
        } else {
            match main.checked_add(1) {
                Some(port) => port,
                None => {
                    return Err(ServerError::Bind {
                        port: main,
                        source: io::Error::new(io::ErrorKind::AddrNotAvailable, "no higher port"),
                    });
                }
            }
        };
        let listener = TokioServer::reserve(start)?;
        Ok(Arc::new(Self {
            main,
            port: listener.address().port(),
            listener: Mutex::new(Some(listener)),
        }))
    }

    /// The port that the descriptor advertises.
    pub fn number(&self) -> u16 {
        self.port
    }
}

/// Start only a published reservation. A discarded replacement closes its own socket.
pub async fn serve(app: Arc<Application>, mut stop: watch::Receiver<bool>) -> Result<()> {
    let mut updates = app.publications.subscribe().updates;
    while !*stop.borrow() {
        let port = app.publications.current().documents.live_port();
        if let Some(port) = port {
            let listener = port
                .listener
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .take();
            if let Some(listener) = listener {
                let application = Arc::new(FrameApplication {
                    app: app.clone(),
                    main: port.main,
                    port: port.port,
                });
                return listener
                    .run(application, stop, Arc::new(FixedLifecycle))
                    .await;
            }
            return Ok(());
        }
        tokio::select! {
            _ = stop.changed() => return Ok(()),
            result = updates.recv() => {
                if matches!(result, Err(broadcast::error::RecvError::Closed)) {
                    return Ok(());
                }
            }
        }
    }
    Ok(())
}

struct FrameApplication {
    app: Arc<Application>,
    main: u16,
    port: u16,
}

#[async_trait]
impl HttpApplication for FrameApplication {
    fn router(self: Arc<Self>, _stop: watch::Receiver<bool>) -> Router {
        live_routes::router(self.app.clone(), self.main, self.port)
    }

    async fn stop_renders(&self) {}

    fn accept_failed(&self, error: &io::Error) {
        self.app.diagnostics.accept_failed(error);
    }

    fn accept_recovered(&self) {
        self.app.diagnostics.accept_recovered();
    }
}

#[cfg(test)]
#[path = "_tests_/live_port_tests.rs"]
mod live_port_tests;
