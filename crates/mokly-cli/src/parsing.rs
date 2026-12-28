//! Argument forms checked before clap's immediate help and version actions.

use std::collections::BTreeSet;
use std::ffi::OsString;

use clap::Parser;
use clap::error::{ContextKind, ErrorKind};

use crate::command_suggestion::{closest_command, missing_command};
use crate::errors::Failure;
use crate::grammar::Cli;

const VALUE_OPTIONS: &[&str] = &[
    "--config",
    "--base",
    "--sidecars",
    "--port",
    "--host-origin",
    "--out",
    "--endpoint",
    "--scope",
    "--token",
    "--project",
    "--code",
    "--name",
    "--repository",
    "--upload-concurrency",
    "--agent",
    "--skill",
];

const BOOLEAN_OPTIONS: &[&str] = &[
    "--watch",
    "--no-watch",
    "--open",
    "--strict",
    "--no-changes",
    "--no-browser",
    "--status",
    "--debug-timings",
    "--base-install-scripts",
    "--no-base-install-scripts",
    "--global",
    "--force",
    "--help",
    "--version",
];

/// A successful immediate response or typed invalid invocation.
#[derive(Debug)]
pub enum ParseError {
    /// Plain help bytes.
    Help(String),
    /// Bare package version bytes.
    Version,
    /// Expected CLI failure.
    Invalid(Failure),
}

/// Parse the CLI with strict short-flag syntax. A path option keeps its exact bytes.
pub fn parse(arguments: &[OsString]) -> Result<Cli, ParseError> {
    let shown: Vec<_> = arguments
        .iter()
        .map(|argument| argument.to_string_lossy().into_owned())
        .collect();
    let words = match preflight(&shown) {
        Ok(words) => words,
        Err(failure) => return Err(ParseError::Invalid(failure)),
    };
    match Cli::try_parse_from(arguments) {
        Ok(cli) => Ok(cli),
        Err(error) if error.kind() == ErrorKind::DisplayHelp => {
            Err(ParseError::Help(error.to_string()))
        }
        Err(error) if error.kind() == ErrorKind::DisplayVersion => Err(ParseError::Version),
        Err(error) => Err(ParseError::Invalid(classify(
            error,
            shown.get(1).map(String::as_str),
            &words,
        ))),
    }
}

fn preflight(arguments: &[String]) -> Result<Vec<&str>, Failure> {
    let mut seen = BTreeSet::new();
    let mut words = Vec::new();
    let mut index = 1;
    while let Some(argument) = arguments.get(index) {
        if argument == "-V" {
            return Err(Failure::UnknownOption {
                option: argument.clone(),
            });
        }
        if (argument.starts_with("-h") && argument != "-h")
            || (argument.starts_with("-v") && argument != "-v")
            || argument.starts_with("-V")
        {
            return Err(Failure::ShortFlag {
                option: argument.clone(),
            });
        }
        let (option, assigned) = argument
            .split_once('=')
            .map_or((argument.as_str(), false), |(option, _)| (option, true));
        let canonical = match option {
            "-h" => "--help",
            "-v" => "--version",
            option => option,
        };
        if assigned && BOOLEAN_OPTIONS.contains(&canonical) {
            return Err(Failure::BooleanAssignment {
                option: canonical.to_owned(),
            });
        }
        if (VALUE_OPTIONS.contains(&canonical) || BOOLEAN_OPTIONS.contains(&canonical))
            && !seen.insert(canonical)
        {
            return Err(Failure::RepeatedOption {
                option: canonical.to_owned(),
            });
        }
        if VALUE_OPTIONS.contains(&option) && !assigned {
            if arguments
                .get(index + 1)
                .is_some_and(|value| value.starts_with('-'))
            {
                return Err(Failure::SeparateHyphen {
                    option: option.to_owned(),
                });
            }
            index += 1;
        }
        if !argument.starts_with('-') {
            words.push(argument.as_str());
        }
        index += 1;
    }
    Ok(words)
}

fn classify(error: clap::Error, command: Option<&str>, words: &[&str]) -> Failure {
    if error.kind() == ErrorKind::InvalidSubcommand
        && let Some(candidate) = error.get(ContextKind::InvalidSubcommand)
    {
        let candidate = candidate.to_string();
        return Failure::UnknownCommand {
            suggestion: closest_command(words, &candidate),
            candidate,
        };
    }
    if matches!(
        error.kind(),
        ErrorKind::MissingSubcommand | ErrorKind::DisplayHelpOnMissingArgumentOrSubcommand
    ) && let Some((detail, suggestion)) = missing_command(words)
    {
        return Failure::MissingCommand { detail, suggestion };
    }
    if error.kind() == ErrorKind::UnknownArgument
        && let Some(option) = error.get(ContextKind::InvalidArg)
    {
        let option = option.to_string();
        if option == "--strict" && !matches!(command, Some("build" | "publish")) {
            return Failure::StrictOutsideBuild;
        }
        return Failure::UnknownOption { option };
    }
    Failure::Syntax { source: error }
}

#[cfg(test)]
#[path = "_tests_/argument_tests.rs"]
mod argument_tests;
