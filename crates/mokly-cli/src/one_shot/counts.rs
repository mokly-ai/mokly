//! Format the latest count and write only eligible plain progress updates.

use std::fmt;

use mokly_cli::output::Style;
use mokly_cli::redaction::{Computed, Message, Redactor};
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;
use mokly_publish::accounting::Progress;
use mokly_sidecar::workers::Clock;

use crate::phase_format::{frame, stepped};
use crate::progress_row;
use crate::terminal::Terminal;

use super::{Count, ProgressMode, State};

impl State {
    pub(super) fn reset_count(&mut self) {
        self.count = None;
        self.schedule = None;
    }

    pub(super) fn spin(&self, style: &Style, terminal: &dyn Terminal, redactor: &Redactor) {
        if let Some(label) = &self.label {
            let label = match &self.count {
                Some(count) => count.label(label, self.step),
                None => stepped(label, self.step),
            };
            let frame = frame(style, label, self.frame, redactor);
            progress_row::replace(terminal, style.columns, &frame);
        }
    }

    pub(super) fn tick(
        &mut self,
        mode: ProgressMode,
        style: &Style,
        terminal: &dyn Terminal,
        clock: &dyn Clock,
        redactor: &Redactor,
    ) {
        if mode == ProgressMode::Spinner {
            self.frame += 1;
            self.spin(style, terminal, redactor);
            return;
        }
        let (Some(interval), Some(schedule), Some(count), Some(label)) = (
            mode.interval(),
            self.schedule.as_mut(),
            self.count.as_ref(),
            self.label.as_ref(),
        ) else {
            return;
        };
        if schedule.written.as_ref() == Some(count) {
            return;
        }
        let now = clock.now_ms();
        if now >= schedule.next_at {
            let line = redactor.redact(&count.label(label, self.step));
            terminal.stdout(&mode.line(line));
            schedule.written = Some(count.clone());
            schedule.next_at = now.saturating_add(interval);
        }
    }
}

impl Count {
    fn label(&self, phase: &Message, step: Option<Step>) -> Message {
        match self {
            Self::Render(count) => stepped(phase, step)
                .fixed(fixed!(" · "))
                .computed(count.done)
                .fixed(fixed!(" of "))
                .computed(count.total)
                .fixed(if count.total == 1 {
                    fixed!(" document")
                } else {
                    fixed!(" documents")
                }),
            Self::Upload(progress) => Message::new().computed(UploadLabel(progress)),
        }
    }
}

/// The upload count label that mokly-publish writes for one progress report.
struct UploadLabel<'a>(&'a Progress);

impl fmt::Display for UploadLabel<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0.label())
    }
}

/// `Progress` holds only counts and a byte size, and `Progress::label` writes
/// them with the fixed words of mokly-publish. So the text holds no input.
impl Computed for UploadLabel<'_> {}
