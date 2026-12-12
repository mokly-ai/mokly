//! Fixtures, scripted process replies and a harness that records each call in order.

use std::collections::{BTreeMap, VecDeque};
use std::mem;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::stream;
use sandbox_interface::{
    BackendSandbox, BackendStreamProcessRequest, BackendWriteFileRequest, Error as SandboxError,
    ProcessEventStream, ProcessStreamEvent, ProcessStreamOutcome, ProviderRef, ResourceKind,
    Result as SandboxResult, SandboxFilesMock, SandboxProcessesMock, SandboxState,
};
use unimock::{Clause, MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::Error;
use crate::request::SandboxRecord;
use crate::sandbox::{BranchSandboxCapabilities, SandboxBranchProvider};

pub(super) const PROVIDER: &str = "sandbox-test-provider";
pub(super) const DEPLOYMENT: &str = "test-branches";
pub(super) const TOKEN: &str = "ghs_cloneSecret.0123456789";
pub(super) const CODE: &str = "connectCodeSecret0123456789";

pub(super) fn provider_ref() -> ProviderRef {
    ProviderRef::new(PROVIDER)
}

pub(super) fn sandbox(state: SandboxState) -> BackendSandbox {
    BackendSandbox {
        provider_ref: provider_ref(),
        state,
    }
}

pub(super) fn record() -> SandboxRecord {
    SandboxRecord {
        id: Uuid::from_u128(1),
        create_operation_id: Uuid::from_u128(2),
        project_id: Uuid::from_u128(3),
    }
}

pub(super) fn gone() -> SandboxError {
    SandboxError::NotFound {
        resource: ResourceKind::Sandbox,
    }
}

pub(super) fn unavailable() -> SandboxError {
    SandboxError::BackendUnavailable {
        backend_id: "e2b".into(),
    }
}

/// The variant of an error, so that a table names the expected variant.
pub(super) fn variant(error: &Error) -> &'static str {
    match error {
        Error::Gone => "gone",
        Error::Unavailable => "unavailable",
        Error::ConnectFailed => "connect-failed",
        Error::Internal(_) => "internal",
    }
}

/// Serve every capability of the provider from one strict mock.
pub(super) fn provider(backend: Unimock) -> SandboxBranchProvider {
    let backend = Arc::new(backend);
    let capabilities = BranchSandboxCapabilities {
        lifecycle: backend.clone(),
        resumable: backend.clone(),
        files: backend.clone(),
        processes: backend,
    };
    SandboxBranchProvider::new(capabilities, DEPLOYMENT.into()).unwrap()
}

/// One recorded file write or process.
#[derive(Debug, Eq, PartialEq)]
pub(super) enum Call {
    Write {
        root: String,
        path: String,
        bytes: Vec<u8>,
    },
    Process {
        program: String,
        args: Vec<String>,
        cwd: Option<String>,
        envs: BTreeMap<String, String>,
        deadline: Duration,
    },
}

/// The expected call of one process.
pub(super) fn process(
    program: &str,
    args: &[&str],
    cwd: &str,
    envs: &[(&str, &str)],
    deadline: u64,
) -> Call {
    Call::Process {
        program: program.into(),
        args: args.iter().map(|arg| (*arg).to_owned()).collect(),
        cwd: Some(cwd.into()),
        envs: envs
            .iter()
            .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
            .collect(),
        deadline: Duration::from_secs(deadline),
    }
}

/// The scripted answer to one process.
pub(super) enum Reply {
    Events(Vec<ProcessStreamEvent>),
    Error(SandboxError),
}

/// A process that exits normally with `code` and prints `stdout`.
pub(super) fn output(code: i32, stdout: &str) -> Reply {
    Reply::Events(vec![
        ProcessStreamEvent::Started { pid: 7 },
        ProcessStreamEvent::Stdout(stdout.as_bytes().to_vec()),
        ProcessStreamEvent::Stderr(b"progress".to_vec()),
        ProcessStreamEvent::Exited {
            exit_code: code,
            exited: true,
        },
        ProcessStreamEvent::Outcome(ProcessStreamOutcome::Completed),
    ])
}

/// A process that exits normally with `code` and prints nothing to standard output.
pub(super) fn exit(code: i32) -> Reply {
    output(code, "")
}

/// A process whose stream ends with `outcome` and no exit.
pub(super) fn ended(outcome: ProcessStreamOutcome) -> Reply {
    Reply::Events(vec![
        ProcessStreamEvent::Started { pid: 7 },
        ProcessStreamEvent::Outcome(outcome),
    ])
}

/// Records each file write and process in call order and answers from scripts.
pub(super) struct Harness {
    calls: Arc<Mutex<Vec<Call>>>,
}

impl Harness {
    /// A backend whose file writes and processes answer from the scripts.
    pub(super) fn files_and_processes(
        writes: Vec<SandboxResult<()>>,
        replies: Vec<Reply>,
    ) -> (Self, Unimock) {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let backend = Unimock::new((
            write_clause(calls.clone(), writes),
            process_clause(calls.clone(), replies),
        ));
        (Self { calls }, backend)
    }

    /// A backend whose processes answer from the script.
    pub(super) fn processes(replies: Vec<Reply>) -> (Self, Unimock) {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let backend = Unimock::new(process_clause(calls.clone(), replies));
        (Self { calls }, backend)
    }

    /// The calls so far, in order.
    pub(super) fn calls(&self) -> Vec<Call> {
        mem::take(&mut *self.calls.lock().unwrap())
    }
}

fn write_clause(calls: Arc<Mutex<Vec<Call>>>, writes: Vec<SandboxResult<()>>) -> impl Clause {
    let writes = Mutex::new(VecDeque::from(writes));
    SandboxFilesMock::write_file
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, request: BackendWriteFileRequest| {
            assert_eq!(request.sandbox_provider_ref, provider_ref());
            calls.lock().unwrap().push(Call::Write {
                root: request.root,
                path: request.path,
                bytes: request.bytes,
            });
            writes
                .lock()
                .unwrap()
                .pop_front()
                .expect("a file write that the test did not script")
        }))
}

/// Answer each process from the script. No credential may reach an argument,
/// and the clone token may reach no environment value.
fn process_clause(calls: Arc<Mutex<Vec<Call>>>, replies: Vec<Reply>) -> impl Clause {
    let replies = Mutex::new(VecDeque::from(replies));
    SandboxProcessesMock::stream_process
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, request: BackendStreamProcessRequest| {
            assert_eq!(request.sandbox_provider_ref, provider_ref());
            for secret in [TOKEN, CODE] {
                assert!(!request.command.contains(secret));
                assert!(request.args.iter().all(|arg| !arg.contains(secret)));
            }
            assert!(request.envs.values().all(|value| !value.contains(TOKEN)));
            calls.lock().unwrap().push(Call::Process {
                program: request.command,
                args: request.args,
                cwd: request.cwd,
                envs: request.envs,
                deadline: request.deadline,
            });
            let reply = replies
                .lock()
                .unwrap()
                .pop_front()
                .expect("a process that the test did not script");
            match reply {
                Reply::Events(events) => {
                    let events: ProcessEventStream = Box::pin(stream::iter(events));
                    Ok(events)
                }
                Reply::Error(error) => Err(error),
            }
        }))
}
