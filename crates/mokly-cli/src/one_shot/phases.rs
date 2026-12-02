//! One-shot phase transitions and their durable output.

use std::time::Duration;

use mokly_catalogue::diagnostic::Warning;
use mokly_cli::build::BuildChanges;
use mokly_cli::build_output;
use mokly_cli::changes_output;
use mokly_cli::output::{Mode, bounded};
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;

use crate::phase_format;
use crate::phase_format::{duration, phase_label, stepped};

use super::{Count, Lines, ProgressMode, State};

impl Phases for Lines {
    fn start(&self, phase: Phase) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let holding = matches!(phase, Phase::Configuration | Phase::Rendering);
        if !holding {
            self.release_note(&mut state);
        }
        state.holding = holding;
        state.reset_count();
        self.erase();
        let now = self.clock.now_ms();
        if let Some(previous) = &state.label {
            let text = format!(
                "{previous} ({})",
                duration(
                    state
                        .started
                        .map_or(Duration::ZERO, |started| Duration::from_millis(
                            now.saturating_sub(started)
                        ))
                )
            );
            if self.mode.plain() {
                self.terminal.stdout(&format!("{text}\n"));
            } else {
                self.terminal
                    .stdout(&phase_format::success(&self.style, &text));
            }
        }
        let label = self.redactor.safe(&phase_label(&phase));
        state.label = Some(label.clone());
        state.step = None;
        state.started = Some(now);
        state.frame = 0;
        match self.mode {
            ProgressMode::Spinner => state.spin(&self.style, self.terminal.as_ref()),
            ProgressMode::RichPipe => self.terminal.stdout(&format!(
                "{}\n",
                bounded(&format!("  {label}…"), self.style.columns)
            )),
            ProgressMode::Plain | ProgressMode::Redraw => {
                self.terminal.stdout(&self.mode.line(&format!("{label}…")));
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
            ProgressMode::Spinner => state.spin(&self.style, self.terminal.as_ref()),
            ProgressMode::Plain | ProgressMode::Redraw => {
                self.terminal
                    .stdout(&self.mode.line(&stepped(label, Some(step))));
            }
            ProgressMode::RichPipe => {}
        }
    }
    fn render_count(&self, count: RenderCount) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.arm_count(&mut state);
        state.count = Some(Count::Render(count));
    }
    fn note(&self, message: &str) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state.holding {
            state.note.get_or_insert_with(|| message.to_owned());
        } else {
            self.emit_note(&state, message);
        }
    }
    fn diagnostic(&self, message: &str) {
        let _state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.erase();
        let message = self.redactor.safe(message);
        let text = if self.style.mode == Mode::Rich {
            bounded(&message, self.style.columns)
        } else {
            message
        };
        self.terminal.stderr(&format!("{text}\n"));
    }
    fn changes(&self, changes: &BuildChanges) {
        let elapsed = self.settle().map(duration);
        self.terminal.stderr(&changes_output::diagnostics(
            &self.style,
            changes,
            &self.redactor,
        ));
        self.terminal.stdout(&changes_output::summary_with_duration(
            &self.style,
            changes,
            &self.redactor,
            elapsed.as_deref(),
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
    fn emit_note(&self, state: &State, message: &str) {
        if state.label.is_some() {
            self.erase();
        }
        self.terminal.stdout(message);
    }
}
