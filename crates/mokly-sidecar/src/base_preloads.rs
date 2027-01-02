//! A base process starts outside the installation, so Node cannot find each module that
//! `NODE_OPTIONS` names there. This module gives such a process the addresses of these modules.

use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{ChildStdout, Command, Stdio};
use std::sync::mpsc;
use std::sync::{Arc, Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::node_options::{NodeOptions, Preload};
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

/// What `dist/sidecar/preload-lookup.js` answers for one module.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub(crate) struct PreloadAnswer {
    /// The address that the base process needs in place of the name.
    pub(crate) address: Option<String>,
    /// The digest of the file that the side loads, when the repository holds this file.
    pub(crate) digest: Option<String>,
}

impl NodeFactory {
    /// The value of `NODE_OPTIONS` for a base process, or `None` when the inherited value stays.
    /// Node then reports each name that it cannot find itself.
    pub(super) fn base_options(
        &self,
        inherited: &str,
        node: &Path,
        entry: &Path,
        base: &Path,
    ) -> Option<String> {
        let installation = self.installation.as_deref()?;
        let installation = dunce::canonicalize(installation).ok()?;
        if installation == base {
            return None;
        }
        let options = NodeOptions::parse(inherited.to_owned())?;
        if options.preloads.is_empty() {
            return None;
        }
        let answers = self.preload_answers(&options, &options.preloads, node, entry, base)?;
        let addresses: Vec<_> = answers.into_iter().map(|answer| answer.address).collect();
        if addresses.iter().all(Option::is_none) {
            return None;
        }
        // A hook of an earlier module can know a name, so an inherited value that works stays.
        let mut trial = Command::new(node);
        trial.arg(program(entry, "preload-trial.js"));
        // Without an answer in time, the value of the project stays too.
        let started = self.output(trial, base)?.ends_with(END);
        (!started).then(|| options.with_addresses(&addresses))
    }

    /// Ask Node for `preloads` as a process that starts in `base` finds them.
    pub(super) fn preload_answers(
        &self,
        options: &NodeOptions,
        preloads: &[Preload],
        node: &Path,
        entry: &Path,
        base: &Path,
    ) -> Option<Vec<PreloadAnswer>> {
        let installation = dunce::canonicalize(self.installation.as_deref()?).ok()?;
        let request = serde_json::to_string(&PreloadRequest {
            base: base.to_str()?.to_owned(),
            installation: installation.to_str()?.to_owned(),
            preloads: preloads.to_vec(),
        })
        .ok()?;
        let mut lookup = Command::new(node);
        lookup
            .arg("--experimental-import-meta-resolve")
            .args(&options.lookup)
            .arg(program(entry, "preload-lookup.js"))
            .arg(request)
            .env_remove("NODE_OPTIONS");
        let answers = self.output(lookup, &installation)?;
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
