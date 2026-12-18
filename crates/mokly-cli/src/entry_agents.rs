//! Compose the agent skill installer with the host paths and terminal.

use std::env;
use std::io;
use std::process::ExitCode;

use mokly_cli::codes::Code;
use mokly_cli::fixed;
use mokly_cli::grammar::AgentsInstall;
use mokly_cli::output::Style;
use mokly_cli::redaction::{Fixed, Message, Redactor};

use crate::agents_install::{InstallError, Outcome, SystemFiles, TARGETS, install, project_root};
use crate::terminal::Terminal;

/// Resolve the install scope and report every selected target's outcome.
pub(super) fn run(
    options: &AgentsInstall,
    style: &Style,
    redactor: &Redactor,
    terminal: &dyn Terminal,
) -> ExitCode {
    let files = SystemFiles;
    let folder = if options.global {
        let Some(home) = env::home_dir() else {
            terminal.stderr(&style.error(
                Code::AgentsInstallFailed,
                fixed!("Mokly could not find your home folder."),
                redactor,
            ));
            return ExitCode::FAILURE;
        };
        Ok(home)
    } else {
        env::current_dir()
    };
    let root = folder.as_deref().map(|folder| {
        if options.global {
            folder
        } else {
            project_root(folder, &files)
        }
    });
    let mut status = ExitCode::SUCCESS;
    for target in TARGETS
        .into_iter()
        .filter(|target| options.agent.is_none_or(|agent| target.agent == agent))
    {
        let path = display_path(target.path, options.global);
        let message = match root {
            Ok(root) => match install(&files, &root.join(target.path.as_str()), options.force) {
                Ok(outcome) => {
                    terminal.stdout(&redactor.redact(&success(outcome, target.name, path)));
                    continue;
                }
                Err(InstallError::OtherSkill) => path.fixed(fixed!(
                    " holds another skill. Run with --force to replace it."
                )),
                Err(InstallError::Write { source }) => write_error(path, &source),
            },
            Err(source) => write_error(path, source),
        };
        terminal.stderr(&style.error(Code::AgentsInstallFailed, message, redactor));
        status = ExitCode::FAILURE;
    }
    status
}

fn display_path(relative: Fixed, global: bool) -> Message {
    let path = Message::new();
    let path = if global {
        path.fixed(fixed!("~/"))
    } else {
        path
    };
    path.fixed(relative)
}

fn success(outcome: Outcome, agent: Fixed, path: Message) -> Message {
    let (prefix, suffix) = match outcome {
        Outcome::Installed => (fixed!("Installed the Mokly skill for "), fixed!(": ")),
        Outcome::Current => (fixed!("The Mokly skill for "), fixed!(" is current: ")),
    };
    Message::new()
        .fixed(prefix)
        .fixed(agent)
        .fixed(suffix)
        .append(path)
        .fixed(fixed!("\n"))
}

fn write_error(path: Message, source: &io::Error) -> Message {
    Message::new()
        .fixed(fixed!("Mokly could not write "))
        .append(path)
        .fixed(fixed!(": "))
        .input(source)
}
