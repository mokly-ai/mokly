//! Launcher and supervisor file expectations for scripted build attempts.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_build_interface::request::BuildRequest;
use sandbox_interface::{
    BackendFileContent, BackendReadFileRequest, Error, ProviderRef, ResourceKind, SandboxFilesMock,
    SandboxProcessOutput, SandboxProcessesMock,
};
use unimock::{Clause, MockFn, matching};
use uuid::Uuid;

use crate::publish_poll::READ_BYTES;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES, ROOT, SCRIPT, SCRIPT_PATH};

use super::fixtures::{INSTALLATION, UPLOAD, process_environment, provider};
use super::script::Call;

type FileReader = dyn FnMut(&str, &BackendReadFileRequest) -> sandbox_interface::Result<BackendFileContent>
    + Send;

pub(super) struct PublishScript {
    read: Box<FileReader>,
    reply: Option<sandbox_interface::Result<SandboxProcessOutput>>,
    pub(super) publishes_files: bool,
}

impl PublishScript {
    pub(super) fn new(
        read: impl FnMut(&str, &BackendReadFileRequest) -> sandbox_interface::Result<BackendFileContent>
        + Send
        + 'static,
    ) -> Self {
        Self {
            read: Box::new(read),
            reply: None,
            publishes_files: true,
        }
    }

    pub(super) fn with_reply(
        mut self,
        reply: sandbox_interface::Result<SandboxProcessOutput>,
    ) -> Self {
        self.reply = Some(reply);
        self
    }

    pub(super) fn failed_launch(code: i32) -> Self {
        Self {
            read: Box::new(|_, _| panic!("failed launcher must not start polling")),
            reply: Some(Ok(SandboxProcessOutput {
                exited: true,
                exit_code: Some(code),
                ..Default::default()
            })),
            publishes_files: false,
        }
    }

    pub(super) fn exited(code: Option<i32>, stdout: &'static [u8], stderr: &'static [u8]) -> Self {
        let status = code.map_or_else(|| "unknown\n".into(), |code| format!("{code}\n"));
        Self::new(move |file, read| {
            let bytes = match file {
                EXIT_FILE => status.as_bytes(),
                HEARTBEAT_FILE => b"1\n",
                _ if file == OUTPUT_FILES[0] => stdout,
                _ if file == OUTPUT_FILES[1] => stderr,
                _ => panic!("unexpected file {file}"),
            };
            Ok(content(read, bytes))
        })
    }
}

pub(super) fn content(read: &BackendReadFileRequest, bytes: &[u8]) -> BackendFileContent {
    let start = read.offset as usize;
    let end = (start + read.max_bytes).min(bytes.len());
    BackendFileContent {
        bytes: bytes.get(start..end).unwrap_or(&[]).to_vec(),
        total_size: bytes.len() as u64,
    }
}

pub(super) fn missing() -> Error {
    Error::NotFound {
        resource: ResourceKind::File,
    }
}

pub(super) fn mocks(
    request: &BuildRequest,
    calls: Arc<Mutex<VecDeque<Call>>>,
    time: Arc<Mutex<DateTime<Utc>>>,
    output_limit: usize,
) -> (impl Clause, impl Clause, impl Clause) {
    let files = Arc::new(Mutex::new(None::<PublishScript>));
    let launched = files.clone();
    let write_calls = calls.clone();
    let directory = format!(".mokly-publish-{}", request.attempt_operation_id);
    let launcher_directory = format!("{ROOT}/{directory}");
    let mut envs = process_environment();
    envs.insert(
        "MOKLY_ENDPOINT".into(),
        request.upload_endpoint.as_str().into(),
    );
    envs.insert("MOKLY_TOKEN".into(), UPLOAD.into());
    envs.insert("MOKLY_PROGRESS".into(), "redraw".into());
    (
        SandboxFilesMock::write_file
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, actual| {
                assert!(write_calls.lock().unwrap()[0].publish.is_some());
                assert_eq!(actual.sandbox_provider_ref, provider());
                assert_eq!(actual.root, "/home/user");
                assert_eq!(actual.path, SCRIPT_PATH);
                assert_eq!(actual.bytes, SCRIPT.as_bytes());
                Ok(())
            })),
        SandboxProcessesMock::run_process
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, actual| {
                let call = calls
                    .lock()
                    .unwrap()
                    .pop_front()
                    .expect("unexpected launcher");
                let mut script = call.publish.expect("expected an ordinary streamed process");
                assert_eq!(actual.sandbox_provider_ref, provider());
                assert_eq!(actual.command, "node");
                let budget = actual.args[3].parse::<u64>().unwrap();
                assert!((1..=call.budget * 1000).contains(&budget));
                assert_eq!(u128::from(budget.min(300_000)), actual.deadline.as_millis());
                let mut args = vec![
                    format!("{ROOT}/{SCRIPT_PATH}"),
                    "launch".into(),
                    launcher_directory.clone(),
                    budget.to_string(),
                    call.program,
                ];
                args.extend(call.args);
                assert_eq!(actual.args, args);
                assert_eq!(actual.cwd.as_deref(), Some(call.cwd.as_str()));
                assert_eq!(actual.envs, envs);
                assert!(actual.deadline > Duration::ZERO);
                assert!(actual.deadline <= Duration::from_secs(call.budget.min(300)));
                for token in [INSTALLATION, UPLOAD] {
                    assert!(!format!("{actual:?}").contains(token));
                    assert!(actual.args.iter().all(|arg| !arg.contains(token)));
                }
                *time.lock().unwrap() += TimeDelta::seconds(call.advance);
                let reply = script.reply.take().unwrap_or_else(|| {
                    Ok(SandboxProcessOutput {
                        exited: true,
                        exit_code: Some(0),
                        ..Default::default()
                    })
                });
                *launched.lock().unwrap() = Some(script);
                reply
            })),
        reads(
            request.attempt_operation_id,
            provider(),
            files,
            output_limit,
        ),
    )
}

pub(super) fn reads(
    operation: Uuid,
    provider: ProviderRef,
    files: Arc<Mutex<Option<PublishScript>>>,
    output_limit: usize,
) -> impl Clause {
    let directory = format!(".mokly-publish-{operation}");
    SandboxFilesMock::read_file
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, actual| {
            assert_eq!(actual.sandbox_provider_ref, provider);
            assert_eq!(actual.root, ROOT);
            let (parent, file) = actual.path.split_once('/').expect("attempt directory");
            assert_eq!(parent, directory);
            if OUTPUT_FILES.contains(&file) {
                assert!(actual.offset <= output_limit as u64);
                assert_eq!(
                    actual.max_bytes,
                    READ_BYTES.min(output_limit + 1 - actual.offset as usize)
                );
            } else {
                assert_eq!(actual.offset, 0);
                assert!(actual.max_bytes <= 64);
            }
            let mut files = files.lock().unwrap();
            let script = files.as_mut().expect("poll before launch");
            (script.read)(file, &actual)
        }))
}
