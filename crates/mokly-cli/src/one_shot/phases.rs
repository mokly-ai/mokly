//! One-shot phase transitions and their durable output.

use std::time::Duration;

use mokly_catalogue::diagnostic::Warning;
use mokly_cli::build::BuildChanges;
use mokly_cli::build_output;
use mokly_cli::changes_output;
use mokly_cli::computed_values::PhaseDuration;
use mokly_cli::output::Mode;
use mokly_cli::redaction::{Message, SafeText};
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;

use crate::phase_format;
use crate::phase_format::{phase_label, stepped};

use super::{Count, Lines, ProgressMode, State};

impl Phases for Lines {
    fn start(&self, phase: Phase) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.release_note(&mut state);
        state.holding = matches!(phase, Phase::Rendering);
        state.reset_count();
        self.erase();
        let now = self.clock.now_ms();
        if let Some(previous) = &state.label {
            let elapsed = state.started.map_or(Duration::ZERO, |started| {
                Duration::from_millis(now.saturating_sub(started))
            });
            let text = previous
                .clone()
                .fixed(fixed!(" ("))
                .computed(PhaseDuration(elapsed))
                .fixed(fixed!(")"));
            if self.mode.plain() {
                self.terminal
                    .stdout(&self.redactor.redact(&text.fixed(fixed!("\n"))));
            } else {
                self.terminal
                    .stdout(&phase_format::success(&self.style, text, &self.redactor));
            }
        }
        let label = phase_label(&phase);
        state.label = Some(label.clone());
        state.step = None;
        state.started = Some(now);
        state.frame = 0;
        match self.mode {
            ProgressMode::Spinner => {
                state.spin(&self.style, self.terminal.as_ref(), &self.redactor);
            }
            ProgressMode::RichPipe => {
                let line = Message::new()
                    .fixed(fixed!("  "))
                    .append(label)
                    .fixed(fixed!("…"));
                let line = self.redactor.redact(&line).bounded(self.style.columns);
                self.terminal
                    .stdout(&(line + &SafeText::from(fixed!("\n"))));
            }
            ProgressMode::Plain | ProgressMode::Redraw => {
                let line = self.redactor.redact(&label.fixed(fixed!("…")));
                self.terminal.stdout(&self.mode.line(line));
            }
        }
    }
    fn step(&self, step: Step) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.reset_count();
        state.step = Some(step);
        let Some(label) = &state.label else {
            return;
        };
        match self.mode {
            ProgressMode::Spinner => {
                state.spin(&self.style, self.terminal.as_ref(), &self.redactor);
            }
            ProgressMode::Plain | ProgressMode::Redraw => {
                let line = self.redactor.redact(&stepped(label, Some(step)));
                self.terminal.stdout(&self.mode.line(line));
            }
            ProgressMode::RichPipe => {}
        }
    }
    fn render_count(&self, count: RenderCount) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.arm_count(&mut state);
        state.count = Some(Count::Render(count));
    }
    fn note(&self, message: &SafeText) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state.holding {
            state.note.get_or_insert_with(|| message.clone());
        } else {
            self.emit_note(&state, message);
        }
    }
    fn diagnostic(&self, message: &Message) {
        let _state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.erase();
        let message = self.redactor.redact(message);
        let mut text = if self.style.mode == Mode::Rich {
            message.bounded(self.style.columns)
        } else {
            message
        };
        text.push_fixed(fixed!("\n"));
        self.terminal.stderr(&text);
    }
    fn changes(&self, changes: &BuildChanges) {
        let elapsed = self.settle();
        self.terminal.stderr(&changes_output::diagnostics(
            &self.style,
            changes,
            &self.redactor,
        ));
        self.terminal.stdout(&changes_output::summary_with_duration(
            &self.style,
            changes,
            &self.redactor,
            elapsed,
        ));
    }
    fn warnings(&self, warnings: &[Warning]) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.release_note(&mut state);
        if warnings.is_empty() {
            return;
        }
        self.erase();
        self.terminal.stderr(&build_output::warnings(
            &self.style,
            warnings,
            &self.redactor,
        ));
    }
}
impl Lines {
    fn release_note(&self, state: &mut State) {
        state.holding = false;
        if let Some(message) = state.note.take() {
            self.emit_note(state, &message);
        }
    }
    fn emit_note(&self, state: &State, message: &SafeText) {
        if state.label.is_some() {
            self.erase();
        }
        self.terminal.stdout(message);
    }
}
