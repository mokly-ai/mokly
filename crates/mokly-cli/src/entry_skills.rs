//! Compose the agent skills installer with the host paths and terminal.

use std::env;
use std::fmt;
use std::io;
use std::process::ExitCode;

use mokly_cli::codes::Code;
use mokly_cli::embedded_skills::{EMBEDDED_SKILLS, EmbeddedSkill};
use mokly_cli::grammar::SkillsInstall;
use mokly_cli::output::Style;
use mokly_cli::redaction::{Computed, Message, Redactor};
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use crate::skills_install::{InstallError, Outcome, SystemFiles, TARGETS, install, project_root};
use crate::terminal::Terminal;

/// Resolve the install scope and report every selected target's outcome.
pub(super) fn run(
    options: &SkillsInstall,
    style: &Style,
    redactor: &Redactor,
    terminal: &dyn Terminal,
) -> ExitCode {
    let files = SystemFiles;
    let folder = if options.global {
        let Some(home) = env::home_dir() else {
            terminal.stderr(&style.error(
                Code::SkillsInstallFailed,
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
    for skill in EMBEDDED_SKILLS.iter().filter(|skill| {
        options
            .skill
            .as_deref()
            .is_none_or(|name| name == skill.name())
    }) {
        for target in TARGETS
            .iter()
            .filter(|target| options.agent.is_none_or(|agent| target.agent == agent))
        {
            let relative = TargetPath(format!("{}/{skill}/SKILL.md", target.folder.as_str()));
            let path = display_path(&relative, options.global);
            let code = Code::SkillsInstallFailed;
            let error = match root {
                Ok(root) => match install(&files, &root.join(&relative.0), skill, options.force) {
                    Ok(outcome) => {
                        terminal.stdout(&redactor.redact(&success(
                            outcome,
                            skill,
                            target.name,
                            path,
                        )));
                        continue;
                    }
                    Err(InstallError::OtherSkill) => style.error_with_recovery(
                        code,
                        path.fixed(fixed!(" holds another skill.")),
                        fixed!("Run with --force to replace it."),
                        redactor,
                    ),
                    Err(InstallError::Write { source }) => {
                        style.error(code, write_error(path, &source), redactor)
                    }
                },
                Err(source) => style.error(code, write_error(path, source), redactor),
            };
            terminal.stderr(&error);
            status = ExitCode::FAILURE;
        }
    }
    status
}

struct TargetPath(String);

impl fmt::Display for TargetPath {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

/// The path joins a fixed agent folder and filename with a compiled skill name.
impl Computed for &TargetPath {}

fn display_path(relative: &TargetPath, global: bool) -> Message {
    let path = Message::new();
    let path = if global {
        path.fixed(fixed!("~/"))
    } else {
        path
    };
    path.computed(relative)
}

fn success(outcome: Outcome, skill: &EmbeddedSkill, agent: Fixed, path: Message) -> Message {
    let (prefix, suffix) = match outcome {
        Outcome::Installed => (fixed!("Installed the "), fixed!(": ")),
        Outcome::Current => (fixed!("The "), fixed!(" is current: ")),
    };
    Message::new()
        .fixed(prefix)
        .computed(skill)
        .fixed(fixed!(" skill for "))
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
