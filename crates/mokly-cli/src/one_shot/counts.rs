//! Format the latest count and write only eligible plain progress updates.

use mokly_cli::output::Style;
use mokly_compare::comparison_steps::Step;
use mokly_sidecar::workers::Clock;

use crate::phase_format::{frame, stepped};
use crate::terminal::Terminal;

use super::{Count, ProgressMode, State};

impl State {
    pub(super) fn reset_count(&mut self) {
        self.count = None;
        self.schedule = None;
    }

    pub(super) fn spin(&self, style: &Style, terminal: &dyn Terminal) {
        if let Some(label) = &self.label {
            let label = match &self.count {
                Some(count) => count.label(label, self.step),
                None => stepped(label, self.step),
            };
            terminal.stdout(&frame(style, &label, self.frame));
        }
    }

    pub(super) fn tick(
        &mut self,
        mode: ProgressMode,
        style: &Style,
        terminal: &dyn Terminal,
        clock: &dyn Clock,
    ) {
        if mode == ProgressMode::Spinner {
            self.frame += 1;
            self.spin(style, terminal);
            return;
        }
        let (Some(interval), Some(schedule), Some(count), Some(label)) = (
            mode.interval(),
            self.schedule.as_mut(),
            self.count.as_ref(),
            self.label.as_deref(),
        ) else {
            return;
        };
        if schedule.written.as_ref() == Some(count) {
            return;
        }
        let now = clock.now_ms();
        if now >= schedule.next_at {
            terminal.stdout(&mode.line(&count.label(label, self.step)));
            schedule.written = Some(count.clone());
            schedule.next_at = now.saturating_add(interval);
        }
    }
}

impl Count {
    fn label(&self, phase: &str, step: Option<Step>) -> String {
        match self {
            Self::Render(count) => {
                let label = stepped(phase, step);
                let noun = if count.total == 1 {
                    "document"
                } else {
                    "documents"
                };
                format!("{label} · {} of {} {noun}", count.done, count.total)
            }
            Self::Upload(progress) => progress.label(),
        }
    }
}
