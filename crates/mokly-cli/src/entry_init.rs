//! Compose setup discovery, writes and terminal presentation.

use std::env;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::Arc;

use mokly_cli::codes::Code;
use mokly_cli::fixed;
use mokly_cli::grammar::Init;
use mokly_cli::output::Style;
use mokly_cli::redaction::{Fixed, Message, Redactor};
use mokly_git::control::{SystemClock, Token};
use mokly_git::system::SystemRunner;
use mokly_platform::processes::SystemProcessGroups;

use crate::command_diagnostics;
use crate::init::contents::SKILL;
use crate::init::error::InitError;
use crate::init::files::SystemFiles;
use crate::init::places::Project;
use crate::init::setup::{Installer, Outcome, Setup};
use crate::terminal::Terminal;

pub(super) fn run(
    options: &Init,
    style: &Style,
    redactor: &Redactor,
    terminal: &dyn Terminal,
) -> ExitCode {
    let runner = SystemRunner {
        groups: Arc::new(SystemProcessGroups),
        cancellation: Arc::new(Token::default()),
        clock: Arc::new(SystemClock::default()),
    };
    let files = &SystemFiles;
    let project = Project {
        files,
        git: &runner,
    };
    let setup: &dyn Setup = &Installer {
        files,
        locate: &project,
    };
    let (cwd, result) = match env::current_dir() {
        Ok(cwd) => {
            let result = setup.run(&cwd, options, &packaged_skill());
            (cwd, result)
        }
        Err(source) => (PathBuf::new(), Err(InitError::io(Path::new("."), source))),
    };
    match result {
        Ok(outcome) => {
            if let Some(path) = &outcome.block_warning {
                let warning = Message::new()
                    .fixed(style.mode.warning_prefix())
                    .input(path)
                    .fixed(fixed!(": kept the file because its Mokly block markers are incomplete or repeated.\n"));
                terminal.stderr(&redactor.redact(&warning));
            }
            terminal.stdout(&redactor.redact(&output(&outcome)));
            ExitCode::SUCCESS
        }
        Err(error) => {
            let error = error.for_output(&cwd);
            terminal.stderr(&failure(&error, style, redactor));
            command_diagnostics::emit(&error, terminal, redactor);
            ExitCode::FAILURE
        }
    }
}

fn output(outcome: &Outcome) -> Message {
    let mut message = Message::new();
    for file in &outcome.files {
        message = message
            .fixed(if file.wrote {
                fixed!("Wrote ")
            } else {
                fixed!("Kept ")
            })
            .input(&file.path)
            .fixed(fixed!("\n"));
    }
    message = step(
        message.fixed(fixed!("\nNext steps:\n1. Install dependencies")),
        outcome,
        fixed!(" install\n"),
    );
    let message = if let Some(skill) = &outcome.skill {
        message
            .fixed(fixed!("2. Read the Mokly skill: "))
            .input(skill)
            .fixed(fixed!("\n3. Check the catalogue"))
    } else {
        message.fixed(fixed!("2. Check the catalogue"))
    };
    step(message, outcome, fixed!(" run mokly:check\n"))
}

fn step(mut message: Message, outcome: &Outcome, suffix: Fixed) -> Message {
    if outcome.package != "." {
        message = message.fixed(fixed!(" in ")).input(&outcome.package);
    }
    message
        .fixed(fixed!(": "))
        .fixed(outcome.manager.name())
        .fixed(suffix)
}

fn failure(
    error: &InitError,
    style: &Style,
    redactor: &Redactor,
) -> mokly_cli::redaction::SafeText {
    let (code, message) = match error {
        InitError::PackageMissing { path } => (
            Code::InitPackageMissing,
            Message::new()
                .input(path.display())
                .fixed(fixed!(": no package.json was found")),
        ),
        InitError::PackageInvalid { path, source } => (
            Code::InitPackageInvalid,
            Message::new()
                .input(path.display())
                .fixed(fixed!(": "))
                .input(source),
        ),
        InitError::PathConflict { path, source } => (
            Code::InitPathConflict,
            Message::new()
                .input(path.display())
                .fixed(fixed!(": "))
                .input(source),
        ),
    };
    style.error(code, message, redactor)
}

fn packaged_skill() -> PathBuf {
    if let Some(root) = env::var_os("MOKLY_PACKAGE_ROOT") {
        return PathBuf::from(root).join(SKILL);
    }
    if let Ok(executable) = env::current_exe() {
        if let Some(scope) = executable
            .ancestors()
            .nth(3)
            .filter(|path| path.ends_with("@mokly"))
        {
            return scope.join("mokly").join(SKILL);
        }
        if let Some(workspace) = executable
            .ancestors()
            .find(|directory| directory.join("packages/mokly/package.json").is_file())
        {
            return workspace.join("packages/mokly").join(SKILL);
        }
    }
    PathBuf::from("@mokly/mokly").join(SKILL)
}
