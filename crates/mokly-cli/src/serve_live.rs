//! Select the live delivery mode from the admitted configuration.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use mokly_cli::redaction::Message;
use mokly_cli::serve::PreparedServe;
use mokly_model::fixed;
use mokly_server::error::Result;
use mokly_server::live_port::LivePort;
use mokly_server::live_views::LiveViews;
use mokly_server::snapshot::Snapshot;
use mokly_server::warnings::RenderWarnings;
use mokly_sidecar::pool::SidecarPool;

use crate::serve_services::ServeOutput;

pub(super) struct ServeLive {
    main: OnceLock<u16>,
    automatic: bool,
    pool: Arc<dyn SidecarPool>,
    output: ServeOutput,
    warned: AtomicBool,
}

pub(super) struct LiveDelivery {
    pub(super) port: Option<Arc<LivePort>>,
    pub(super) views: Option<Arc<LiveViews>>,
}

impl ServeLive {
    pub(super) fn new(automatic: bool, pool: Arc<dyn SidecarPool>, output: ServeOutput) -> Self {
        Self {
            main: OnceLock::new(),
            automatic,
            pool,
            output,
            warned: AtomicBool::new(false),
        }
    }

    pub(super) fn main_bound(&self, port: u16) {
        let _ = self.main.set(port);
    }

    pub(super) fn prepare(
        &self,
        prepared: &PreparedServe,
        previous: Option<&Snapshot>,
        hosted: bool,
        warnings: Arc<dyn RenderWarnings>,
    ) -> Result<LiveDelivery> {
        let config = &prepared.config;
        let enabled = (0..config.part_count())
            .any(|part| !config.modules.disabled_live_parts.contains(&part));
        let port = if hosted {
            None
        } else {
            previous
                .and_then(|old| old.documents.live_port())
                .or_else(|| enabled.then(|| self.reserve()).flatten())
        };
        let views = if enabled && (hosted || port.is_some()) {
            LiveViews::prepare(
                config,
                prepared.generation.as_ref(),
                self.pool.clone(),
                warnings,
            )?
        } else {
            None
        };
        Ok(LiveDelivery { port, views })
    }

    fn reserve(&self) -> Option<Arc<LivePort>> {
        let main = *self.main.get()?;
        match LivePort::reserve(main, self.automatic) {
            Ok(port) => Some(port),
            Err(error) => {
                if !self.warned.swap(true, Ordering::AcqRel) {
                    let line = Message::new()
                        .fixed(self.output.style.mode.warning_prefix())
                        .fixed(fixed!("Serve could not open a port for live screens, so every screen stays static: "))
                        .input(error)
                        .fixed(fixed!("\n"));
                    self.output
                        .terminal
                        .stderr(&self.output.redactor.redact(&line));
                }
                None
            }
        }
    }
}
