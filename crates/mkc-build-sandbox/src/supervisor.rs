//! Supervisor asset delivery, launcher request and attempt file access.

use std::time::Duration;

use mkc_build_interface::request::BuildRequest;
use sandbox_interface::{
    BackendFileContent, BackendReadFileRequest, BackendRunProcessRequest, BackendWriteFileRequest,
    PROCESS_RUN_MAX_DEADLINE, ProviderRef, SandboxFiles, SandboxProcesses,
};
use uuid::Uuid;

use crate::command::Command;
use crate::failure::Failure;

pub(crate) const ROOT: &str = "/home/user";
pub(crate) const SCRIPT_PATH: &str = ".mokly-publish-supervisor.mjs";
pub(crate) const SCRIPT: &str = include_str!("publish_supervisor.mjs");
pub(crate) const OUTPUT_FILES: [&str; 2] = ["stdout", "stderr"];
pub(crate) const HEARTBEAT_FILE: &str = "heartbeat";
pub(crate) const EXIT_FILE: &str = "exit";
const RECORD_LIMIT: usize = 32;
const LAUNCH_OUTPUT_LIMIT: usize = 4096;

pub(crate) struct Supervisor<'a> {
    pub(crate) operation: Uuid,
    pub(crate) provider: &'a ProviderRef,
    pub(crate) files: &'a dyn SandboxFiles,
}

impl Supervisor<'_> {
    pub(crate) async fn write_script(&self) -> Result<(), Failure> {
        match self
            .files
            .write_file(BackendWriteFileRequest {
                sandbox_provider_ref: self.provider.clone(),
                root: ROOT.into(),
                path: SCRIPT_PATH.into(),
                bytes: SCRIPT.as_bytes().to_vec(),
            })
            .await
        {
            Ok(()) => Ok(()),
            Err(_) => Err(Failure::SupervisorWrite),
        }
    }

    pub(crate) async fn launch(
        &self,
        processes: &dyn SandboxProcesses,
        command: &Command,
        request: &BuildRequest,
        budget: Duration,
    ) -> Result<(), Failure> {
        let mut args = vec![
            format!("{ROOT}/{SCRIPT_PATH}"),
            "launch".into(),
            format!("{ROOT}/{}", directory(self.operation)),
            command.program.clone(),
        ];
        args.extend(command.args.iter().cloned());
        match processes
            .run_process(BackendRunProcessRequest {
                sandbox_provider_ref: self.provider.clone(),
                command: "node".into(),
                args,
                cwd: Some(command.cwd.clone()),
                envs: command.environment(request),
                stdout_limit: LAUNCH_OUTPUT_LIMIT,
                stderr_limit: LAUNCH_OUTPUT_LIMIT,
                deadline: budget.min(PROCESS_RUN_MAX_DEADLINE),
            })
            .await
        {
            Ok(output)
                if output.exited
                    && output.exit_code == Some(0)
                    && !output.stdout_overflowed
                    && !output.stderr_overflowed =>
            {
                Ok(())
            }
            _ => Err(Failure::SupervisorLaunch),
        }
    }

    pub(crate) async fn read(
        &self,
        file: &str,
        offset: u64,
        max_bytes: usize,
    ) -> sandbox_interface::Result<BackendFileContent> {
        self.files
            .read_file(BackendReadFileRequest {
                sandbox_provider_ref: self.provider.clone(),
                root: ROOT.into(),
                path: format!("{}/{file}", directory(self.operation)),
                offset,
                max_bytes,
            })
            .await
    }

    /// Read a complete, atomic one-line status record.
    pub(crate) async fn record(&self, file: &str) -> Option<String> {
        let content = self.read(file, 0, RECORD_LIMIT).await.ok()?;
        if content.bytes.len() as u64 != content.total_size {
            return None;
        }
        let mut record = String::from_utf8(content.bytes).ok()?;
        if record.pop() != Some('\n') {
            return None;
        }
        Some(record)
    }
}

fn directory(operation: Uuid) -> String {
    format!(".mokly-publish-{operation}")
}
