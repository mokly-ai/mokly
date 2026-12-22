//! One Serve terminal owner erases progress before every durable output line.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use mokly_cli::cancellation::Cancellation;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_server::changes::{ChangeCancellation, ChangeCommit, ChangeRun};
use tokio::sync::watch;
use tokio::time;

use crate::diagnostic_lines::DiagnosticLines;
use crate::phase_format::{frame, stepped};
use crate::serve_diagnostics::ServeDiagnostics;
use crate::terminal::Terminal;

/// The sequence that erases the progress line.
const ERASE: Fixed = fixed!("\r\x1b[2K");

#[cfg_attr(test, unimock::unimock(api = ProgressMock))]
#[async_trait]
pub(super) trait Progress: Send + Sync {
    /// Write readiness before releasing the one shared startup cache notice.
    fn ready(&self, layout: &SafeText);
    /// Show `label` while its comparison runs. Each line that shows the label
    /// is one message, redacted once.
    fn begin(&self, label: Message, cancel: Arc<dyn ChangeCancellation>) -> Box<dyn ChangeRun>;
    /// Show `step` beside the label that `cancel` began, while that label owns the line.
    fn step(&self, cancel: &Arc<dyn ChangeCancellation>, step: Step);
    async fn animate(&self, stop: watch::Receiver<bool>);
}

struct Label {
    id: u64,
    text: Message,
    step: Option<Step>,
    frame: usize,
    cancel: Arc<dyn ChangeCancellation>,
}
#[derive(Default)]
struct State {
    next: u64,
    label: Option<Label>,
    closed: bool,
    ready: bool,
    cache_notice: Option<SafeText>,
}

pub(super) struct ServeProgress {
    state: Arc<Mutex<State>>,
    terminal: Arc<dyn Terminal>,
    cancellation: Arc<dyn Cancellation>,
    style: Style,
    redactor: Arc<Redactor>,
    animate: bool,
}
impl ServeProgress {
    pub(super) fn new(
        style: Style,
        terminal: Arc<dyn Terminal>,
        cancellation: Arc<dyn Cancellation>,
        redactor: Arc<Redactor>,
        tty: bool,
    ) -> Self {
        let animate = style.mode == Mode::Rich && tty;
        Self {
            state: Arc::new(Mutex::new(State::default())),
            terminal,
            cancellation,
            style,
            redactor,
            animate,
        }
    }
    pub(super) fn diagnostics(self: Arc<Self>) -> Arc<dyn DiagnosticLines> {
        Arc::new(ServeDiagnostics {
            style: self.style.clone(),
            redactor: self.redactor.clone(),
            terminal: self,
        })
    }
    fn write(&self, text: &SafeText, error: bool) {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.output(&state, text, error);
    }
    fn output(&self, state: &State, text: &SafeText, error: bool) {
        if text.is_empty() {
            return;
        }
        if self.animate && state.label.is_some() {
            self.terminal.stdout(&SafeText::from(ERASE));
        }
        if error {
            self.terminal.stderr(text);
        } else {
            self.terminal.stdout(text);
        }
    }
    fn tick(&self) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let Some(label) = &mut state.label else {
            return;
        };
        if label.cancel.cancelled() || self.cancellation.requested() {
            self.terminal.stdout(&SafeText::from(ERASE));
            state.label = None;
            return;
        }
        label.frame = label.frame.wrapping_add(1);
        self.terminal.stdout(&frame(
            &self.style,
            stepped(&label.text, label.step),
            label.frame,
            &self.redactor,
        ));
    }
}
impl Terminal for ServeProgress {
    fn stdout(&self, text: &SafeText) {
        self.write(text, false);
    }
    fn cache_notice(&self, text: &SafeText) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state.closed || self.cancellation.requested() {
            state.cache_notice = None;
        } else if state.ready {
            self.output(&state, text, false);
        } else {
            state.cache_notice.get_or_insert_with(|| text.clone());
        }
    }
    fn stderr(&self, text: &SafeText) {
        self.write(text, true);
    }
    fn raw_mode(&self, enabled: bool) {
        let _state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.terminal.raw_mode(enabled);
    }
}

#[async_trait]
impl Progress for ServeProgress {
    fn ready(&self, layout: &SafeText) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state.closed || self.cancellation.requested() {
            state.cache_notice = None;
            return;
        }
        self.output(&state, layout, false);
        state.ready = true;
        if let Some(notice) = state.cache_notice.take() {
            self.output(&state, &notice, false);
        }
    }
    fn begin(&self, label: Message, cancel: Arc<dyn ChangeCancellation>) -> Box<dyn ChangeRun> {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if self.style.mode == Mode::Plain
            || state.closed
            || cancel.cancelled()
            || self.cancellation.requested()
        {
            return Box::new(EmptyRun);
        }
        if self.animate && state.label.is_some() {
            self.terminal.stdout(&SafeText::from(ERASE));
        }
        state.next = state.next.wrapping_add(1);
        let id = state.next;
        state.label = Some(Label {
            id,
            text: label.clone(),
            step: None,
            frame: 0,
            cancel,
        });
        self.terminal.stdout(&if self.animate {
            frame(&self.style, label, 0, &self.redactor)
        } else {
            let line = Message::new()
                .fixed(fixed!("  "))
                .append(label)
                .fixed(fixed!("…"));
            self.redactor.redact(&line).bounded(self.style.columns) + &SafeText::from(fixed!("\n"))
        });
        Box::new(Run {
            state: self.state.clone(),
            terminal: self.terminal.clone(),
            animate: self.animate,
            id,
        })
    }
    fn step(&self, cancel: &Arc<dyn ChangeCancellation>, step: Step) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let Some(label) = state.label.as_mut() else {
            return;
        };
        if !Arc::ptr_eq(&label.cancel, cancel)
            || label.cancel.cancelled()
            || self.cancellation.requested()
        {
            return;
        }
        label.step = Some(step);
        if self.animate {
            self.terminal.stdout(&frame(
                &self.style,
                stepped(&label.text, label.step),
                label.frame,
                &self.redactor,
            ));
        }
    }
    async fn animate(&self, mut stop: watch::Receiver<bool>) {
        if !self.animate {
            return;
        }
        let period = Duration::from_millis(80);
        let mut interval = time::interval_at(time::Instant::now() + period, period);
        interval.set_missed_tick_behavior(time::MissedTickBehavior::Skip);
        while !*stop.borrow() && stop.has_changed().is_ok() && !self.cancellation.requested() {
            tokio::select! {
                biased;
                _ = stop.changed() => {},
                _ = interval.tick() => self.tick(),
            }
        }
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.closed = true;
        if state.label.take().is_some() {
            self.terminal.stdout(&SafeText::from(ERASE));
        }
    }
}

struct Run {
    state: Arc<Mutex<State>>,
    terminal: Arc<dyn Terminal>,
    animate: bool,
    id: u64,
}
impl ChangeRun for Run {
    fn finish(&self) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state
            .label
            .as_ref()
            .is_some_and(|label| label.id == self.id)
        {
            if self.animate {
                self.terminal.stdout(&SafeText::from(ERASE));
            }
            state.label = None;
        }
    }
}
impl Drop for Run {
    fn drop(&mut self) {
        self.finish();
    }
}
struct EmptyRun;
impl ChangeRun for EmptyRun {
    fn finish(&self) {}
}

pub(super) struct TerminalEvent<'a>(pub(super) &'a dyn Fn());
impl ChangeCommit for TerminalEvent<'_> {
    fn apply(&self) -> bool {
        (self.0)();
        true
    }
}

#[cfg(test)]
#[path = "_tests_/serve_progress_tests.rs"]
mod serve_progress_tests;

#[cfg(test)]
#[path = "_tests_/serve_progress_cache_tests.rs"]
mod serve_progress_cache_tests;
