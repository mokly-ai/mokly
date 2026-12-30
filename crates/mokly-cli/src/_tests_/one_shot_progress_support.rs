//! A fake clock and a recorded terminal for one-shot progress.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, mpsc};

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_sidecar::workers::ClockMock;
use unimock::{MockFn, Unimock, matching};

use crate::terminal::TerminalMock;

use super::{Lines, ProgressMode, State};

type Events = Vec<(&'static str, String)>;

pub(super) struct Report {
    pub(super) lines: Lines,
    now: Arc<AtomicU64>,
    events: Arc<Mutex<Events>>,
    columns: Arc<Mutex<Option<usize>>>,
}

impl Report {
    pub(super) fn new(mode: ProgressMode) -> Self {
        Self::on_stdout(mode, None)
    }

    /// Report to a terminal of `columns` columns, or to a pipe when it is `None`.
    pub(super) fn on_stdout(mode: ProgressMode, columns: Option<usize>) -> Self {
        let now = Arc::new(AtomicU64::new(0));
        let clock_time = now.clone();
        let clock = Arc::new(Unimock::new(
            ClockMock::now_ms
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| clock_time.load(Ordering::Relaxed))),
        ));
        let events = Arc::new(Mutex::new(Vec::new()));
        let stdout = events.clone();
        let stderr = events.clone();
        let width = Arc::new(Mutex::new(columns));
        let current = width.clone();
        let terminal = Unimock::new((
            TerminalMock::columns
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| *current.lock().unwrap())),
            TerminalMock::stdout
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, text| {
                    stdout.lock().unwrap().push(("stdout", text.to_string()));
                })),
            TerminalMock::stderr
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, text| {
                    stderr.lock().unwrap().push(("stderr", text.to_string()));
                })),
        ))
        .no_verify_in_drop();
        let (stop, _) = mpsc::channel();
        Self {
            lines: Lines {
                clock,
                cwd: "/repo".into(),
                style: Style {
                    mode: if mode.plain() {
                        Mode::Plain
                    } else {
                        Mode::Rich
                    },
                    color: false,
                    ascii: false,
                    columns: 80,
                },
                redactor: Arc::new(Redactor::default()),
                terminal: mode.terminal(Arc::new(terminal), columns),
                state: Arc::new(Mutex::new(State::default())),
                stop,
                timer: Mutex::new(None),
                mode,
            },
            now,
            events,
            columns: width,
        }
    }

    /// Change the width of the terminal, or stop its answer with `None`.
    pub(super) fn resize(&self, columns: Option<usize>) {
        *self.columns.lock().unwrap() = columns;
    }

    pub(super) fn time(&self, now: u64) {
        self.now.store(now, Ordering::Relaxed);
    }

    pub(super) fn tick(&self, now: u64) {
        self.time(now);
        self.lines.state.lock().unwrap().tick(
            self.lines.mode,
            &self.lines.style,
            self.lines.terminal.as_ref(),
            self.lines.clock.as_ref(),
            &self.lines.redactor,
        );
    }

    pub(super) fn events(&self) -> Events {
        self.events.lock().unwrap().clone()
    }

    pub(super) fn stdout(&self) -> String {
        self.events
            .lock()
            .unwrap()
            .iter()
            .filter(|(stream, _)| *stream == "stdout")
            .map(|(_, text)| text.as_str())
            .collect()
    }
}
