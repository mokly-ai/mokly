//! Swap setup before dependency installation in the build sandbox.

use async_trait::async_trait;
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;

use crate::command::{Command, args};
use crate::process::ProcessDriver;

/// The swap file is on the root file system, because `/tmp` is a small tmpfs.
const SWAP_PATH: &str = "/swapfile";
/// The `fallocate` length of the swap file: 4 GiB.
const SWAP_SIZE: &str = "4GiB";

/// Swap setup at the start of the install step.
#[async_trait]
pub(crate) trait Swap: Send + Sync {
    /// Attempt to enable swap for the build.
    async fn enable(&self) -> Result<(), BuildOutcome>;
}

/// Sets up a 4 GiB swap file in the build sandbox.
pub(crate) struct SwapFile<'a> {
    /// Identifies the build attempt in a warning.
    pub(crate) request: &'a BuildRequest,
    /// Runs each swap command as an install process with the install idle
    /// budget and the attempt deadline.
    pub(crate) process: &'a dyn ProcessDriver,
}

#[async_trait]
impl Swap for SwapFile<'_> {
    async fn enable(&self) -> Result<(), BuildOutcome> {
        let commands: [(&str, &[&str]); 4] = [
            ("fallocate", &["-l", SWAP_SIZE, SWAP_PATH]),
            ("chmod", &["600", SWAP_PATH]),
            ("mkswap", &[SWAP_PATH]),
            ("swapon", &[SWAP_PATH]),
        ];
        for (command, arguments) in commands {
            let mut argv = args(&["-n", command]);
            argv.extend(args(arguments));
            let result = self
                .process
                .run(BuildStep::Install, Command::new("sudo", argv, "/"))
                .await?;
            if result.exit_code != Some(0) {
                tracing::warn!(
                    build_id = %self.request.build_id,
                    attempt_operation_id = %self.request.attempt_operation_id,
                    command = %command,
                    exit_code = ?result.exit_code,
                    "build swap setup failed. The build continues without swap"
                );
                self.process
                    .run(
                        BuildStep::Install,
                        Command::new("sudo", args(&["-n", "rm", "-f", SWAP_PATH]), "/"),
                    )
                    .await?;
                return Ok(());
            }
        }
        Ok(())
    }
}
