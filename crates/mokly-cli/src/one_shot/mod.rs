//! One owner for one-shot phases, warnings, progress, and durable completion.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use mokly_cli::output::Style;
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::static_build::RenderCount;
use mokly_compare::comparison_steps::Step;
use mokly_publish::accounting::Progress;
use mokly_sidecar::workers::Clock;

use crate::terminal::Terminal;

mod counts;
mod mode;
mod output;
mod phases;
mod progress;
mod redraw;

use mode::ProgressMode;
pub(super) use mode::command_output;

pub(super) struct Lines {
    clock: Arc<dyn Clock>,
    cwd: PathBuf,
    style: Style,
    redactor: Arc<Redactor>,
    terminal: Arc<dyn Terminal>,
    state: Arc<Mutex<State>>,
    stop: mpsc::Sender<()>,
    timer: Mutex<Option<thread::JoinHandle<()>>>,
    mode: ProgressMode,
}

#[derive(Default)]
struct State {
    label: Option<Message>,
    step: Option<Step>,
    count: Option<Count>,
    schedule: Option<Schedule>,
    started: Option<u64>,
    frame: usize,
    note: Option<SafeText>,
    holding: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum Count {
    Render(RenderCount),
    Upload(Progress),
}

struct Schedule {
    next_at: u64,
    written: Option<Count>,
}

#[cfg(test)]
#[path = "../_tests_/one_shot_tests.rs"]
mod one_shot_tests;

#[cfg(test)]
#[path = "../_tests_/one_shot_cache_tests.rs"]
mod cache_tests;

#[cfg(test)]
#[path = "../_tests_/comparison_duration_tests.rs"]
mod comparison_duration_tests;

#[cfg(test)]
#[path = "../_tests_/publication_progress_tests.rs"]
mod publication_progress_tests;

#[cfg(test)]
#[path = "../_tests_/one_shot_progress_support.rs"]
mod progress_support;

#[cfg(test)]
#[path = "../_tests_/one_shot_progress_tests.rs"]
mod progress_tests;

#[cfg(test)]
#[path = "../_tests_/one_shot_redraw_tests.rs"]
mod redraw_tests;
