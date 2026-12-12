//! The detached start of `mokly connect` from the home folder.
//!
//! A process request inherits the template's environment, and a backend
//! refuses `PATH`, `HOME` and every `LD_` and `DYLD_` name in its variables.
//! So a short Node.js launcher builds the environment of connect: it drops
//! each `LD_` and `DYLD_` variable and sets `HOME` and a fixed `PATH`. The
//! code reaches connect only through the environment, never through an argv.

use std::collections::BTreeMap;
use std::time::Duration;

use sandbox_interface::{ProviderRef, SandboxProcesses};

use crate::error::{Error, Result};
use crate::paths::{CONNECT_PATH, CONNECT_STATE, HOME, MOKLY, NODE, REPO};
use crate::process::{Command, Run, run};
use crate::request::ConnectRequest;

/// The launcher, which Node.js runs from its `--eval` argument. It stops the
/// connect that the PID file names, starts the new one in its own session with
/// its output appended to the log, and writes the new PID file.
pub(crate) const LAUNCHER: &str = include_str!("connect_launcher.mjs");

/// The time limit of the launcher, which waits at most 5 seconds for an
/// earlier connect to stop.
const LAUNCH_LIMIT: Duration = Duration::from_secs(120);

pub(crate) async fn start(
    processes: &dyn SandboxProcesses,
    sandbox: &ProviderRef,
    request: &ConnectRequest,
) -> Result<()> {
    match run(processes, sandbox, launch(request)).await {
        Run::Exited { code: 0, .. } => Ok(()),
        Run::Exited { .. } => Err(Error::ConnectFailed),
        Run::Gone => Err(Error::Gone),
        Run::TimedOut | Run::Failed => Err(Error::Unavailable),
    }
}

fn launch(request: &ConnectRequest) -> Command {
    let record = request.record_id.to_string();
    let config = format!("{REPO}/{}", request.config_path);
    let args = [
        "--input-type=module",
        "--eval",
        LAUNCHER,
        "--",
        CONNECT_STATE,
        HOME,
        CONNECT_PATH,
        MOKLY,
        "connect",
        "--name",
        &record,
        "--config",
        &config,
    ];
    Command {
        program: NODE.into(),
        args: args.iter().map(|arg| (*arg).to_owned()).collect(),
        cwd: HOME.into(),
        envs: BTreeMap::from([
            (
                "MOKLY_CONNECT_CODE".to_owned(),
                request.code.expose().to_owned(),
            ),
            ("MOKLY_ENDPOINT".to_owned(), request.endpoint.clone()),
        ]),
        time_limit: LAUNCH_LIMIT,
        capture_stdout: false,
    }
}
