//! A base process starts outside the installation, so Node cannot find each module that
//! `NODE_OPTIONS` names there. This module gives such a process the addresses of these modules.

use std::io::Read;
use std::path::Path;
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

/// What `dist/sidecar/preload-trial.js` writes last.
const STARTED: &str = "\nmokly: started";

/// The argument of `dist/sidecar/preload-lookup.js`.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreloadRequest {
    /// The source folder in which the base process starts.
    pub(crate) base: String,
    /// The working repository, with the installed packages.
    pub(crate) installation: String,
    /// The modules of `NODE_OPTIONS`, in their order.
    pub(crate) preloads: Vec<Preload>,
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
        let request = serde_json::to_string(&PreloadRequest {
            base: base.to_str()?.to_owned(),
            installation: installation.to_str()?.to_owned(),
            preloads: options.preloads.clone(),
        })
        .ok()?;
        let program = |name| entry.with_file_name("sidecar").join(name);
        let mut lookup = Command::new(node);
        lookup
            .arg("--experimental-import-meta-resolve")
            .args(&options.lookup)
            .arg(program("preload-lookup.js"))
            .arg(request)
            .env_remove("NODE_OPTIONS");
        let addresses: Vec<Option<String>> =
            serde_json::from_str(&self.output(lookup, &installation)?).ok()?;
        if addresses.iter().all(Option::is_none) {
            return None;
        }
        // A hook of an earlier module can know a name, so an inherited value that works stays.
        let mut trial = Command::new(node);
        trial.arg(program("preload-trial.js"));
        let started = self
            .output(trial, base)
            .is_some_and(|output| output.ends_with(STARTED));
        (!started).then(|| options.with_addresses(&addresses))
    }

    /// The output of a short Node process that starts in `folder`, or `None` when it fails to
    /// start or to end. Its tree never outlives this call.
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
        let mut process = match self.groups.attach(process) {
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
        // The process closed its output, so only its root is left to end.
        process.started();
        output.lock().unwrap_or_else(PoisonError::into_inner).take()
    }
}

fn text(mut stdout: ChildStdout) -> Option<String> {
    let mut text = String::new();
    stdout.read_to_string(&mut text).ok()?;
    Some(text)
}
