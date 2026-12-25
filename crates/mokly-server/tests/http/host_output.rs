//! Capture hosted render output from the warning and diagnostic hooks in order.

use std::io;
use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::types::RenderGeneration;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::asset_streams::TemporaryAssets;
use mokly_server::backend::GraphDocuments;
use mokly_server::diagnostics::{Diagnostics, FailureText};
use mokly_server::error::ServerError;
use mokly_server::host_origin::HostHeaders;
use mokly_server::public_read::ConfinedReader;
use mokly_server::snapshot::Snapshot;
use mokly_server::warnings::{RenderWarnings, TracingWarnings};
use mokly_static::error::Error;

#[derive(Clone, Debug)]
pub(crate) enum Event {
    Warnings {
        warnings: Vec<Warning>,
        failed: bool,
    },
    Failure(String),
}

#[derive(Default)]
pub(crate) struct HostOutput(Mutex<Vec<Event>>);

impl HostOutput {
    pub(crate) fn events(&self) -> Vec<Event> {
        self.0.lock().unwrap().clone()
    }
}

impl RenderWarnings for HostOutput {
    fn report(&self, warnings: &[Warning], failed: bool) {
        self.0.lock().unwrap().push(Event::Warnings {
            warnings: warnings.to_vec(),
            failed,
        });
    }
}

impl Diagnostics for HostOutput {
    fn failed(&self, error: &ServerError) {
        self.0
            .lock()
            .unwrap()
            .push(Event::Failure(error.to_string()));
    }

    fn accept_failed(&self, _error: &io::Error) {}

    fn accept_recovered(&self) {}
}

impl FailureText for HostOutput {
    fn diagnostics(&self, error: &ServerError) -> Vec<BuildDiagnostic> {
        let ServerError::FrameProbe { source, .. } = error else {
            return Vec::new();
        };
        let Error::FrameProbe { route, reason } = source.as_ref() else {
            return Vec::new();
        };
        let reason = reason.to_string();
        let detail = reason.trim_start_matches("[mokly-static/frame_probe] ");
        vec![BuildDiagnostic {
            code: "build-invalid".into(),
            text: format!("[mokly/build-invalid] {route}: {detail}"),
        }]
    }
}

pub(super) fn documents(
    generation: Arc<dyn RenderGeneration>,
    public: Arc<ConfinedReader>,
    host: Option<HostHeaders>,
    output: &Arc<HostOutput>,
    previous: Option<&Snapshot>,
) -> Arc<GraphDocuments> {
    let warnings: Arc<dyn RenderWarnings> = if host.is_some() {
        output.clone()
    } else {
        Arc::new(TracingWarnings)
    };
    let documents = GraphDocuments::new(generation, public, warnings, Arc::new(TemporaryAssets));
    let documents = match host {
        Some(host) => documents
            .with_host_origin(Some(host))
            .with_failure_text(output.clone()),
        None => documents,
    };
    Arc::new(match previous {
        Some(previous) => documents.with_replaced(previous),
        None => documents,
    })
}
