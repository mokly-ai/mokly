//! Opt-in structured timing output excludes source data and error payloads.

use std::fmt;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use mokly_cli::fixed;
use mokly_cli::redaction::{Computed, Message, Redactor, SafeText};
use mokly_graph::cache::{CacheStats, RenderCache};
use mokly_sidecar::process_clock::SystemClock;
use mokly_sidecar::workers::Clock;
use serde_json::{Value, json};
use tracing::span::{Attributes, Id, Record};
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::Layer;
use tracing_subscriber::layer::{Context, SubscriberExt};
use tracing_subscriber::registry::LookupSpan;

use crate::serve_trace_cache;
use crate::serve_trace_fields::Fields;
use crate::serve_trace_stages::stage;
use crate::terminal::Terminal;

pub(super) struct Timings {
    terminal: Arc<dyn Terminal>,
    session: String,
    clock: Arc<dyn Clock>,
    next: AtomicU64,
    redactor: Arc<Redactor>,
    cache: Arc<dyn RenderCache>,
}

/// Install the timing layer over the command's one render cache.
pub(super) fn install(
    terminal: Arc<dyn Terminal>,
    session: String,
    redactor: Arc<Redactor>,
    cache: Arc<dyn RenderCache>,
) -> bool {
    let layer = Timings {
        terminal,
        session,
        clock: Arc::new(SystemClock::default()),
        next: AtomicU64::new(1),
        redactor,
        cache,
    };
    tracing::subscriber::set_global_default(tracing_subscriber::registry().with(layer)).is_ok()
}

struct SpanTiming {
    id: u64,
    parent: Option<u64>,
    stage: &'static str,
    started: u64,
    fields: Fields,
    documents: u64,
    fragments: u64,
    cache_hits: u64,
    cache: Option<CacheStats>,
}

/// One `--debug-timings` record.
struct TimingRecord(Value);

impl fmt::Display for TimingRecord {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(&self.0, formatter)
    }
}

/// A record holds only allowlisted Mokly values: the stage names, ids,
/// counts, and clock readings of this layer, the session of the command, and
/// the timing fields that `serve_trace_fields.rs` allowlists, which exclude
/// source data and error payloads. So it holds no input, and it prints
/// without redaction as before.
impl Computed for TimingRecord {}

impl Timings {
    fn elapsed(&self) -> u64 {
        self.clock.now_ms()
    }
    /// Write one record after the fixed `[mokly:timing]` tag.
    fn write(&self, record: Value) {
        let mut line = SafeText::from(fixed!("[mokly:timing] "));
        line.push_computed(TimingRecord(record));
        line.push_fixed(fixed!("\n"));
        self.terminal.stderr(&line);
    }
    fn emit(&self, span: &SpanTiming, event: &str) {
        let elapsed = self.elapsed();
        let mut record = json!({"schemaVersion":1,"session":self.session,"pid":std::process::id(),
            "role":"core","stage":span.stage,"id":span.id,"event":event,"elapsedMs":elapsed});
        if let Some(parent) = span.parent {
            record["parentId"] = json!(parent);
        }
        for (key, value) in &span.fields.values {
            record[key] = value.clone();
        }
        if event == "counts" && matches!(span.stage, "review.compare-views" | "review.capture-side")
        {
            for (key, value) in &span.fields.counts {
                record[key] = value.clone();
            }
        }
        if event == "end" {
            record["durationMs"] = json!(elapsed.saturating_sub(span.started));
            record["status"] = json!(if span.fields.error { "error" } else { "ok" });
        } else if event == "counts" && span.stage == "serve.background" {
            record["documents"] = json!(span.documents);
            record["fragments"] = json!(span.fragments);
            record["cacheHits"] = json!(span.cache_hits);
        }
        self.write(record);
    }
    fn emit_cache(&self, span: &SpanTiming, start: &CacheStats) {
        let mut record = json!({"schemaVersion":1,"session":self.session,"pid":std::process::id(),
            "role":"core","stage":"render.cache","event":"counts",
            "id":self.next.fetch_add(1, Ordering::SeqCst),"parentId":span.id,
            "elapsedMs":self.elapsed(),"phase":span.stage});
        for (key, value) in serve_trace_cache::counts(start, &self.cache.stats()) {
            record[key] = value;
        }
        self.write(record);
    }
}

impl<S> Layer<S> for Timings
where
    S: Subscriber + for<'a> LookupSpan<'a>,
{
    fn on_new_span(&self, attributes: &Attributes<'_>, id: &Id, context: Context<'_, S>) {
        let name = attributes.metadata().name();
        if !stage(name) {
            return;
        }
        let Some(span) = context.span(id) else {
            return;
        };
        let parent = span.parent().and_then(|parent| {
            parent
                .scope()
                .find_map(|span| span.extensions().get::<SpanTiming>().map(|value| value.id))
        });
        let mut fields = Fields::default();
        attributes.record(&mut fields);
        let timing = SpanTiming {
            id: self.next.fetch_add(1, Ordering::SeqCst),
            parent,
            stage: name,
            started: self.elapsed(),
            fields,
            documents: 0,
            fragments: 0,
            cache_hits: 0,
            cache: serve_trace_cache::phase(name).then(|| self.cache.stats()),
        };
        self.emit(&timing, "start");
        span.extensions_mut().insert(timing);
    }
    fn on_record(&self, id: &Id, values: &Record<'_>, context: Context<'_, S>) {
        if let Some(span) = context.span(id)
            && let Some(timing) = span.extensions_mut().get_mut::<SpanTiming>()
        {
            values.record(&mut timing.fields);
        }
    }
    fn on_event(&self, event: &Event<'_>, context: Context<'_, S>) {
        let target = event.metadata().target();
        let mut fields = Fields {
            base_speculation: target == "mokly::build_base",
            ..Fields::default()
        };
        event.record(&mut fields);
        if let Some(line) = fields.sidecar_timing {
            let line = Message::new().input(line).fixed(fixed!("\n"));
            self.terminal.stderr(&self.redactor.redact(&line));
            return;
        }
        let stage = match target {
            "mokly::render_store" => Some("render.store"),
            "mokly::build_base" => Some("review.base-speculation"),
            "mokly::base_install_prefetch" => Some("review.base-install-prefetch"),
            _ => None,
        };
        if let Some(stage) = stage
            && fields.values.get("event").is_some()
        {
            let mut record = json!({"schemaVersion":1,"session":self.session,"pid":std::process::id(),"role":"core","stage":stage,"id":self.next.fetch_add(1, Ordering::SeqCst),"elapsedMs":self.elapsed()});
            for (name, value) in fields.values {
                record[name] = value;
            }
            self.write(record);
            return;
        }
        if let Some(operation) = fields.values.get("operation") {
            let record = json!({"schemaVersion":1,"session":self.session,"pid":std::process::id(),"role":"core","stage":"sidecar.operation","event":"counts","id":self.next.fetch_add(1, Ordering::SeqCst),"elapsedMs":self.elapsed(),"operation":operation,"worker":fields.values.get("worker"),"count":1});
            self.write(record);
        }

        if *event.metadata().level() == Level::ERROR
            && let Some(span) = context.event_span(event)
            && let Some(timing) = span.extensions_mut().get_mut::<SpanTiming>()
        {
            timing.fields.error = true;
        }
    }
    fn on_close(&self, id: Id, context: Context<'_, S>) {
        let Some(span) = context.span(&id) else {
            return;
        };
        let Some(timing) = span.extensions_mut().remove::<SpanTiming>() else {
            return;
        };
        for parent in span.scope().skip(1) {
            let mut extensions = parent.extensions_mut();
            if let Some(background) = extensions.get_mut::<SpanTiming>()
                && background.stage == "serve.background"
            {
                if timing.stage == "render.document" {
                    background.documents += 1;
                    background.cache_hits += u64::from(timing.fields.cache_hit);
                }
                if timing.stage == "render.fragment" {
                    background.fragments += 1;
                }
                break;
            }
        }
        if timing.stage == "serve.background"
            || (matches!(timing.stage, "review.compare-views" | "review.capture-side")
                && timing.fields.counts.contains_key("views"))
        {
            self.emit(&timing, "counts");
        }
        if let Some(start) = &timing.cache {
            self.emit_cache(&timing, start);
        }
        self.emit(&timing, "end");
    }
}

#[cfg(test)]
#[path = "_tests_/bundle_timing_tests.rs"]
mod bundle_timing_tests;

#[cfg(test)]
#[path = "_tests_/cache_trace_tests.rs"]
mod cache_trace_tests;

#[cfg(test)]
#[path = "_tests_/render_store_trace_tests.rs"]
mod render_store_trace_tests;

#[cfg(test)]
#[path = "_tests_/cache_codec_trace_tests.rs"]
mod cache_codec_trace_tests;

#[cfg(test)]
#[path = "_tests_/capture_trace_tests.rs"]
mod capture_trace_tests;

#[cfg(test)]
#[path = "_tests_/extraction_trace_tests.rs"]
mod extraction_trace_tests;

#[cfg(test)]
#[path = "_tests_/serve_trace_tests.rs"]
mod serve_trace_tests;

#[cfg(test)]
#[path = "_tests_/eager_trace_tests.rs"]
mod eager_trace_tests;

#[cfg(test)]
#[path = "_tests_/sidecar_trace_tests.rs"]
mod sidecar_trace_tests;

#[cfg(test)]
#[path = "_tests_/stylesheet_trace_tests.rs"]
mod stylesheet_trace_tests;

#[cfg(test)]
#[path = "_tests_/comparison_trace_tests.rs"]
mod comparison_trace_tests;

#[cfg(test)]
#[path = "_tests_/sidecar_stop/mod.rs"]
mod sidecar_stop_tests;

#[cfg(test)]
#[path = "_tests_/reuse_trace_tests.rs"]
mod reuse_trace_tests;
