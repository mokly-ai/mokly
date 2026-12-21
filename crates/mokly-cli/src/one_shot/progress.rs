//! One-shot animation, count scheduling, and upload progress.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::Duration;

use mokly_cli::output::Style;
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_cli::static_build::Phase;
use mokly_model::fixed;
use mokly_publish::accounting::Progress;
use mokly_publish::runtime::Reporter;
use mokly_sidecar::process_clock::SystemClock;
use mokly_sidecar::workers::Clock;

use crate::phase_format::{frame, phase_label};
use crate::terminal::Terminal;

use super::{Count, Lines, ProgressMode, Schedule, State};

impl Lines {
    pub(crate) fn new(
        style: Style,
        redactor: Arc<Redactor>,
        terminal: Arc<dyn Terminal>,
        cwd: PathBuf,
        mode: ProgressMode,
    ) -> Self {
        let state = Arc::new(Mutex::new(State::default()));
        let (stop, receiver) = mpsc::channel();
        let clock: Arc<dyn Clock> = Arc::new(SystemClock::new());
        let timer = if mode != ProgressMode::RichPipe {
            let state = state.clone();
            let style = style.clone();
            let terminal = terminal.clone();
            let clock = clock.clone();
            let redactor = redactor.clone();
            thread::Builder::new()
                .name("mokly-progress".into())
                .spawn(move || {
                    while receiver.recv_timeout(Duration::from_millis(80))
                        == Err(mpsc::RecvTimeoutError::Timeout)
                    {
                        let mut state = state.lock().unwrap_or_else(|error| error.into_inner());
                        state.tick(mode, &style, terminal.as_ref(), clock.as_ref(), &redactor);
                    }
                })
                .ok()
        } else {
            None
        };
        Self {
            clock,
            cwd,
            style,
            redactor,
            terminal,
            state,
            stop,
            timer: Mutex::new(timer),
            mode,
        }
    }
    pub(super) fn erase(&self) {
        if self.mode == ProgressMode::Spinner {
            self.terminal.stdout(&SafeText::from(fixed!("\r\x1b[2K")));
        }
    }

    pub(super) fn arm_count(&self, state: &mut State) {
        if let Some(interval) = self.mode.interval()
            && state.schedule.is_none()
        {
            state.schedule = Some(Schedule {
                next_at: self.clock.now_ms().saturating_add(interval),
                written: None,
            });
        }
    }

    pub(crate) fn clear(&self) {
        let _ = self.settle();
    }
    pub(super) fn settle(&self) -> Option<Duration> {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if state.label.is_some() {
            self.erase();
        }
        state.label = None;
        state.step = None;
        state.reset_count();
        state
            .started
            .take()
            .map(|started| Duration::from_millis(self.clock.now_ms().saturating_sub(started)))
    }
}
impl Reporter for Lines {
    fn round(&self, _: usize) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.reset_count();
        self.arm_count(&mut state);
        let label = phase_label(&Phase::Uploading);
        if self.mode == ProgressMode::Spinner {
            self.terminal.stdout(&frame(
                &self.style,
                label.clone(),
                state.frame,
                &self.redactor,
            ));
        }
        state.label = Some(label);
    }
    fn progress(&self, progress: &Progress) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state
            .label
            .get_or_insert_with(|| phase_label(&Phase::Uploading));
        state.count = Some(Count::Upload(progress.clone()));
        if self.mode == ProgressMode::Spinner {
            state.spin(&self.style, self.terminal.as_ref(), &self.redactor);
        }
    }
}

impl Drop for Lines {
    fn drop(&mut self) {
        let _ = self.stop.send(());
        if let Some(handle) = self
            .timer
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take()
        {
            let _ = handle.join();
        }
        self.clear();
    }
}
