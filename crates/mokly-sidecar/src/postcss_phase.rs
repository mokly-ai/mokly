//! Last known PostCSS child phases used in timeout diagnostics.
//!
//! The summary gives Mokly's words, such as the phase names and their states,
//! as fixed parts, and each duration and the last module URL that the child
//! process reports as input parts.

use std::sync::{Arc, Mutex};

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use serde::Deserialize;

const PREFIX: &str = "[mokly:postcss-phase] ";
const PHASES: [Fixed; 4] = [
    fixed!("spawn"),
    fixed!("config-load"),
    fixed!("plugin-construction"),
    fixed!("stylesheet-run"),
];

#[derive(Clone, Default)]
pub(super) struct PhaseState(Arc<Mutex<State>>);

#[derive(Default)]
struct State {
    records: [Option<Record>; 4],
    last_module_url: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
struct Record {
    phase: String,
    event: String,
    #[serde(rename = "elapsedMs")]
    elapsed_ms: f64,
    #[serde(rename = "durationMs")]
    duration_ms: Option<f64>,
    #[serde(rename = "moduleUrl")]
    module_url: Option<String>,
}

impl PhaseState {
    pub(super) fn reset_stylesheet(&self) {
        self.0
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .records[3] = None;
    }

    pub(super) fn record(&self, line: &str) -> bool {
        let Some(payload) = line.strip_prefix(PREFIX) else {
            return false;
        };
        let Ok(record) = serde_json::from_str::<Record>(payload) else {
            return false;
        };
        if record.event == "module" && record.phase == "module" {
            self.0
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .last_module_url = record.module_url;
            return true;
        }
        let Some(index) = PHASES
            .iter()
            .position(|phase| phase.as_str() == record.phase)
        else {
            return false;
        };
        if !matches!(record.event.as_str(), "start" | "end") {
            return false;
        }
        let mut state = self.0.lock().unwrap_or_else(|error| error.into_inner());
        state.records[index] = Some(record);
        true
    }

    /// The last known phases, such as `PostCSS phases: spawn=complete 3ms,
    /// config-load=not-started, plugin-construction=not-started,
    /// stylesheet-run=running at 8ms`, then the last module URL when the
    /// child reported one. Each duration is input, in whole milliseconds.
    pub(super) fn summary(&self) -> Option<MessageText> {
        let state = self.0.lock().unwrap_or_else(|error| error.into_inner());
        if state.records.iter().all(Option::is_none) && state.last_module_url.is_none() {
            return None;
        }
        let mut summary = MessageText::from(fixed!("PostCSS phases: "));
        for (index, (name, record)) in PHASES.iter().zip(&state.records).enumerate() {
            if index > 0 {
                summary.push_fixed(fixed!(", "));
            }
            summary.push_fixed(*name);
            match record {
                Some(record) if record.event == "end" => {
                    summary.push_fixed(fixed!("=complete "));
                    let duration = record.duration_ms.unwrap_or(record.elapsed_ms);
                    summary.push_input(format_args!("{duration:.0}"));
                    summary.push_fixed(fixed!("ms"));
                }
                Some(record) => {
                    summary.push_fixed(fixed!("=running at "));
                    summary.push_input(format_args!("{:.0}", record.elapsed_ms));
                    summary.push_fixed(fixed!("ms"));
                }
                None => summary.push_fixed(fixed!("=not-started")),
            }
        }
        if let Some(url) = &state.last_module_url {
            summary.push_fixed(fixed!("; last module URL: "));
            summary.push_input(url);
        }
        Some(summary)
    }
}

#[cfg(test)]
#[path = "_tests_/postcss_phase_tests.rs"]
mod postcss_phase_tests;
