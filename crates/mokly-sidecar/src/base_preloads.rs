//! A base process starts outside the installation, so Node cannot find each module that
//! `NODE_OPTIONS` names there. This module gives such a process the addresses of these modules.

use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{ChildStdout, Command, Stdio};
use std::sync::atomic::Ordering;
use std::sync::mpsc;
use std::sync::{Arc, Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::node_options::{Change, NodeOptions, Preload, is_absolute, quoted};
use crate::preload_digest::Preloads;
use crate::process_environment;
use crate::process_factory::NodeFactory;
use crate::process_reaper::{Reaper, retire_unattached};
use crate::process_startup::StartupTiming;

/// The bound of each short process. The lookup runs no project code, and the trial runs the
/// modules that the base process loads first.
const DEADLINE_MS: u64 = 30_000;

/// The last text of each short process. A module of `NODE_OPTIONS` can write more before and after
/// it, and a process that it starts can keep the output open.
const END: &str = "mokly: end\n";

/// The argument of `dist/sidecar/preload-lookup.js`.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreloadRequest {
    /// The source folder in which a process of the side starts.
    pub(crate) base: String,
    /// The working repository, with the installed packages.
    pub(crate) installation: String,
    /// The modules of `NODE_OPTIONS`, in their order.
    pub(crate) preloads: Vec<Preload>,
}

/// The answer of `dist/sidecar/preload-lookup.js`.
#[derive(Clone, Debug, Default, Deserialize, Serialize, TS)]
pub(crate) struct PreloadAnswers {
    /// What it found for each module, in their order.
    pub(crate) modules: Vec<PreloadAnswer>,
    /// The options that a base process needs in front of the modules, to find their imports.
    pub(crate) options: Vec<String>,
}

/// What a side loads for one module.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub(crate) struct PreloadAnswer {
    /// The address that the base process needs in place of the name.
    pub(crate) address: Option<String>,
    /// Whether the commit of the side lacks the file, so that the side has no such module.
    pub(crate) absent: bool,
    /// The path of the file that the side loads, when the repository holds this file.
    pub(crate) file: Option<PathBuf>,
}

impl PreloadAnswer {
    fn change(&self) -> Change<'_> {
        match &self.address {
            _ if self.absent => Change::Remove,
            Some(address) => Change::Address(address),
            None => Change::Keep,
        }
    }
}

impl NodeFactory {
    /// Give a base process `command` the modules of its side. The inherited value of `NODE_OPTIONS`
    /// stays when it loads them, and Node then reports each name that it cannot find itself. The value
    /// of the project also stays when Node gives no answer in time.
    pub(super) fn base_options(
        &self,
        command: &mut Command,
        node: &Path,
        entry: &Path,
        root: &Path,
    ) -> Option<()> {
        // Also for the working tree, this reads the files of the modules before a process starts.
        let known = self.known_preloads(node, entry, root)?;
        if known.installation == root {
            return None;
        }
        let (options, modules) = (&known.options, &known.answers.modules);
        let changes: Vec<_> = modules.iter().map(PreloadAnswer::change).collect();
        let authored = modules.iter().any(|module| module.file.is_some());
        if !authored && changes.iter().all(|change| *change == Change::Keep) {
            return None;
        }
        // An absolute name works on each side, and it gives the file of the working tree.
        let fixed: Vec<_> = (options.preloads.iter())
            .map(|preload| is_absolute(&preload.name))
            .collect();
        let of = |which: &dyn Fn(bool, Change<'_>) -> bool| -> Vec<_> {
            (fixed.iter().zip(&changes))
                .map(|(fixed, change)| match which(*fixed, *change) {
                    true => *change,
                    false => Change::Keep,
                })
                .collect()
        };
        // A hook of an earlier module can know a name, so an inherited name that works stays.
        let only_fixed = of(&|fixed, _| fixed);
        let mut value = options.with_changes(&only_fixed);
        if !self.starts(&value, &known, node, entry, root)? {
            let start: String = (known.answers.options.iter())
                .map(|option| quoted(option) + " ")
                .collect();
            value = start.clone() + &options.with_changes(&changes);
            // The file of the base can need a package that the installation no longer has.
            if only_fixed.iter().any(|change| *change != Change::Keep)
                && !self.starts(&value, &known, node, entry, root)?
            {
                known.unknown.store(true, Ordering::Relaxed);
                value =
                    options.with_changes(&of(&|fixed, change| fixed && change == Change::Remove));
                if !self.starts(&value, &known, node, entry, root)? {
                    let rest = of(&|fixed, change| !fixed || change == Change::Remove);
                    value = start + &options.with_changes(&rest);
                }
            }
        }
        command.env("NODE_OPTIONS", value);
        Some(())
    }

    /// Whether Node loads each module of a value in the base sources, or `None` without an answer
    /// in time. The value of the project then stays, so nobody knows which files the base loads.
    fn starts(
        &self,
        value: &str,
        known: &Preloads,
        node: &Path,
        entry: &Path,
        root: &Path,
    ) -> Option<bool> {
        let mut trial = Command::new(node);
        trial
            .arg(program(entry, "preload-trial.js"))
            .env("NODE_OPTIONS", value);
        let output = self.output(trial, root);
        if output.is_none() {
            known.unknown.store(true, Ordering::Relaxed);
        }
        Some(output?.ends_with(END))
    }

    /// Ask Node for the modules of `options` as a process that starts in `root` finds them.
    pub(super) fn preload_answers(
        &self,
        options: &NodeOptions,
        installation: &Path,
        node: &Path,
        entry: &Path,
        root: &Path,
    ) -> Option<PreloadAnswers> {
        let request = serde_json::to_string(&PreloadRequest {
            base: root.to_str()?.to_owned(),
            installation: installation.to_str()?.to_owned(),
            preloads: options.preloads.clone(),
        })
        .ok()?;
        let mut lookup = Command::new(node);
        lookup
            .arg("--experimental-import-meta-resolve")
            .args(&options.lookup)
            .arg(program(entry, "preload-lookup.js"))
            .arg(request)
            .env_remove("NODE_OPTIONS");
        let answers = self.output(lookup, installation)?;
        serde_json::from_str(answers.strip_suffix(END)?).ok()
    }

    /// The output of a short Node process that starts in `folder`, to [`END`] or to the end of the
    /// output. It is `None` when the process does not start, or when the time runs out. The
    /// process and each one that it started stop before this call returns.
    fn output(&self, mut command: Command, folder: &Path) -> Option<String> {
        command
            .current_dir(folder)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        process_environment::apply(
            &mut command,
            std::env::vars_os().map(|(name, _)| name),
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
            tracing::warn!("a check of the NODE_OPTIONS modules of a base timed out");
            return None;
        }
        output.lock().unwrap_or_else(PoisonError::into_inner).take()
    }
}

fn program(entry: &Path, name: &str) -> PathBuf {
    entry.with_file_name("sidecar").join(name)
}

fn text(stdout: ChildStdout) -> Option<String> {
    let mut stdout = BufReader::new(stdout);
    let mut text = Vec::new();
    while !text.ends_with(END.as_bytes()) && stdout.read_until(b'\n', &mut text).ok()? > 0 {}
    Some(String::from_utf8_lossy(&text).into_owned())
}
