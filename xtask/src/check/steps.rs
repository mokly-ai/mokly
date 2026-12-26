//! The steps of a suite and their runner, which the public and the private task
//! runner share.

use std::path::Path;

use crate::command::{CommandRunner, CommandSpec};
use crate::error::Result;

/// One step of a suite plan.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Step {
    /// Run one command.
    Run(CommandSpec),
    /// Run the lanes at the same time and each lane's commands in order.
    Concurrent(Vec<Vec<CommandSpec>>),
}

impl Step {
    /// The commands of this step, lane by lane.
    pub(crate) fn commands(self) -> Vec<CommandSpec> {
        match self {
            Self::Run(command) => vec![command],
            Self::Concurrent(lanes) => lanes.into_iter().flatten().collect(),
        }
    }
}

/// Run the steps of one suite in order, each command in the workspace.
///
/// A failed command stops the suite unless it keeps going; the suite then
/// fails with the first failure after its later steps ran. A command that
/// retries once fails only when its second attempt fails too. A failed lane
/// group stops the suite.
pub fn run_steps(runner: &dyn CommandRunner, workspace: &Path, steps: Vec<Step>) -> Result<()> {
    let mut first_failure = None;
    for step in steps {
        match step {
            Step::Run(command) => {
                let keep_going = command.keeps_going();
                let command = command.in_directory(workspace);
                let mut result = runner.run(&command);
                if let Err(error) = &result
                    && command.retries_once()
                {
                    eprintln!("{error}; the second and last attempt follows");
                    result = runner.run(&command);
                }
                match result {
                    Err(error) if keep_going => {
                        first_failure.get_or_insert(error);
                    }
                    Err(error) => return Err(first_failure.unwrap_or(error)),
                    Ok(()) => {}
                }
            }
            Step::Concurrent(lanes) => {
                let lanes: Vec<Vec<_>> = lanes
                    .into_iter()
                    .map(|lane| {
                        lane.into_iter()
                            .map(|command| command.in_directory(workspace))
                            .collect()
                    })
                    .collect();
                if let Err(error) = runner.run_concurrently(&lanes) {
                    return Err(first_failure.unwrap_or(error));
                }
            }
        }
    }
    first_failure.map_or(Ok(()), Err)
}

/// Fail early, with install steps, when the Rust test runner is missing.
pub fn require_nextest() -> CommandSpec {
    CommandSpec::new("node").args(["xtask/scripts/require-nextest.mjs"])
}
