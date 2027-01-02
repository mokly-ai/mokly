//! A trial starts Node with the modules of `NODE_OPTIONS`. It tells whether a side can load them, and
//! which files they load before the program of Mokly.

use std::collections::BTreeSet;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{ChildStdout, Command, Stdio};
use std::sync::{Arc, Mutex, PoisonError, mpsc};
use std::{env, fs};

use mokly_model::material::digest;

use crate::node_options::quoted;
use crate::process_environment;
use crate::process_factory::NodeFactory;
use crate::process_reaper::{Reaper, retire_unattached};
use crate::process_startup::StartupTiming;

/// The bound of each short process. The lookup runs no project code, and the trial runs the
/// modules that a process of the side loads first.
const DEADLINE_MS: u64 = 30_000;

/// The last text of each short process. A module of `NODE_OPTIONS` can write more before and after
/// it, and a process that it starts can keep the output open.
pub(super) const END: &str = "mokly: end\n";

/// The start of a line that `dist/sidecar/preload-records.js` writes.
const RECORD: char = '\u{1e}';

/// What one start with the modules told.
pub(super) struct Trial {
    /// Whether Node loaded each module.
    pub(super) starts: bool,
    /// The files that they load, or `None` when nobody knows all of them.
    pub(super) loads: Option<BTreeSet<PathBuf>>,
}

/// The programs and the folder of the short processes of one side.
#[derive(Clone, Copy)]
pub(super) struct TrialSide<'a> {
    pub(super) node: &'a Path,
    pub(super) entry: &'a Path,
    pub(super) root: &'a Path,
}

impl NodeFactory {
    /// Start Node with `start`, the options of Mokly, and then `value`. `record` are the options that
    /// tell the files. They can change a start, so only a start without them tells that one fails.
    /// This gives `None` without an answer in time.
    pub(super) fn trial(
        &self,
        side: TrialSide<'_>,
        start: &[String],
        record: &[String],
        value: &str,
    ) -> Option<Trial> {
        if !record.is_empty()
            && let Some(output) = self.start(side, start, record, value)
            && output.ends_with(END)
        {
            return Some(Trial {
                starts: true,
                loads: loads(&output),
            });
        }
        Some(Trial {
            starts: self.start(side, start, &[], value)?.ends_with(END),
            loads: None,
        })
    }

    /// The files that the modules of `value` load, or `None` when nobody knows all of them.
    pub(super) fn recorded(
        &self,
        side: TrialSide<'_>,
        record: &[String],
        value: &str,
    ) -> Option<BTreeSet<PathBuf>> {
        let output = self.start(side, &[], record, value)?;
        output.ends_with(END).then(|| loads(&output)).flatten()
    }

    fn start(
        &self,
        side: TrialSide<'_>,
        start: &[String],
        record: &[String],
        value: &str,
    ) -> Option<String> {
        let mut trial = Command::new(side.node);
        trial
            .arg(program(side.entry, "preload-trial.js"))
            .env("NODE_OPTIONS", with_options(&[start, record], value));
        if !record.is_empty() {
            let installation = dunce::canonicalize(self.installation.as_deref()?).ok()?;
            trial.env("MOKLY_PRELOAD_RECORDS", installation);
        }
        self.output(trial, side.root)
    }

    /// The output of a short Node process that starts in `folder`, to [`END`] or to the end of the
    /// output. It is `None` when the process does not start, or when the time runs out. The
    /// process and each one that it started stop before this call returns.
    pub(super) fn output(&self, mut command: Command, folder: &Path) -> Option<String> {
        command
            .current_dir(folder)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        process_environment::apply(
            &mut command,
            env::vars_os().map(|(name, _)| name),
            folder,
            cfg!(windows),
            false,
        );
        self.groups.configure(&mut command).ok()?;
        let mut process = self.parent.spawn(command).ok()?;
        let stdout = process.stdout.take();
        let timing = Arc::new(StartupTiming::default());
        let _process = match self.groups.attach(process) {
            Ok(tree) => Reaper::new(Arc::new(tree), timing, Arc::clone(&self.groups)),
            Err(failure) => {
                retire_unattached(failure, &timing, self.groups.as_ref());
                return None;
            }
        };
        let output = Arc::new(Mutex::new(None));
        let (ended, end) = mpsc::sync_channel(1);
        let result = Arc::clone(&output);
        let read = Box::new(move || {
            *result.lock().unwrap_or_else(PoisonError::into_inner) = stdout.and_then(text);
            let _ = ended.send(());
        });
        self.threads.spawn(read).ok()?;
        let deadline = self.clock.now_ms().saturating_add(DEADLINE_MS);
        if !self.clock.exited(&end, deadline) {
            tracing::warn!("a check of the NODE_OPTIONS modules timed out");
            return None;
        }
        output.lock().unwrap_or_else(PoisonError::into_inner).take()
    }
}

/// A program of Mokly for a short process.
pub(super) fn program(entry: &Path, name: &str) -> PathBuf {
    entry.with_file_name("sidecar").join(name)
}

/// A value of `NODE_OPTIONS` behind options of Mokly.
pub(super) fn with_options(options: &[&[String]], value: &str) -> String {
    let options = options.iter().copied().flatten();
    options
        .map(|option| quoted(option) + " ")
        .collect::<String>()
        + value
}

/// Each file that the lines of a trial name, and its real path when it is another one. It is `None`
/// after an unknown load, and when a file changed since a module saw it.
fn loads(output: &str) -> Option<BTreeSet<PathBuf>> {
    let mut files = BTreeSet::new();
    for line in output.lines().filter_map(|line| line.strip_prefix(RECORD)) {
        let (file, seen): (PathBuf, Option<String>) = serde_json::from_str(line).ok()?;
        if seen
            .is_some_and(|seen| seen != fs::read(&file).map(|now| digest(&now)).unwrap_or_default())
        {
            return None;
        }
        let real = dunce::canonicalize(&file).ok();
        let real = real.filter(|file| fs::metadata(file).is_ok_and(|file| file.is_file()));
        if let Some(real) = real {
            files.extend([file, real]);
        }
    }
    Some(files)
}

fn text(stdout: ChildStdout) -> Option<String> {
    let mut stdout = BufReader::new(stdout);
    let mut text = Vec::new();
    while !text.ends_with(END.as_bytes()) && stdout.read_until(b'\n', &mut text).ok()? > 0 {}
    Some(String::from_utf8_lossy(&text).into_owned())
}

#[cfg(test)]
#[path = "_tests_/preload_trial_tests.rs"]
mod preload_trial_tests;
