//! Suggest a public command or group help for an invalid invocation.

use std::fmt;

use clap::{Command, CommandFactory};

use crate::grammar::Cli;
use crate::redaction::Computed;

/// Diagnostic text formed from public command definitions.
#[derive(Debug)]
pub struct CommandText(String);

impl fmt::Display for CommandText {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

/// Constructors join names from the static `Cli::command` tree with fixed
/// text. The typed arguments select commands in that tree.
impl Computed for &CommandText {}

/// Suggest a public command near the typo or help for a selected group.
pub(crate) fn closest_command(words: &[&str], candidate: &str) -> Option<CommandText> {
    let root = Cli::command();
    let (group, mut path) = command_prefix(&root, words);
    let [typed, following @ ..] = words.get(path.len() - 1..)? else {
        return None;
    };
    if *typed != candidate {
        return None;
    }
    if let Some(child) = closest_child(group, typed) {
        path.push(child.get_name());
        Some(complete_command(child, path, following))
    } else if path.len() > 1 && group.has_subcommands() {
        Some(complete_command(group, path, &[]))
    } else {
        None
    }
}

/// Name the available commands of a bare group and suggest a way to run it.
pub(crate) fn missing_command(words: &[&str]) -> Option<(CommandText, CommandText)> {
    let root = Cli::command();
    let (group, mut path) = command_prefix(&root, words);
    if path.len() == 1 || path.len() != words.len() + 1 {
        return None;
    }
    let children: Vec<_> = public_commands(group).collect();
    if children.is_empty() {
        return None;
    }
    let choices: Vec<_> = children.iter().map(|child| child.get_name()).collect();
    let detail = CommandText(format!(
        "{} needs a command: {}.",
        path.join(" "),
        choices.join(", ")
    ));
    let suggestion = if let [only] = children.as_slice() {
        path.push(only.get_name());
        complete_command(only, path, &[])
    } else {
        complete_command(group, path, &[])
    };
    Some((detail, suggestion))
}

fn command_prefix<'a>(root: &'a Command, words: &[&str]) -> (&'a Command, Vec<&'a str>) {
    let mut path = vec![root.get_name()];
    let mut command = root;
    for word in words {
        let Some(child) = command
            .find_subcommand(*word)
            .filter(|child| !child.is_hide_set())
        else {
            break;
        };
        path.push(child.get_name());
        command = child;
    }
    (command, path)
}

fn complete_command<'a>(
    mut command: &'a Command,
    mut path: Vec<&'a str>,
    words: &[&str],
) -> CommandText {
    for word in words {
        let Some(child) = closest_child(command, word) else {
            break;
        };
        path.push(child.get_name());
        command = child;
    }
    if command.has_subcommands() {
        path.push("--help");
    }
    CommandText(path.join(" "))
}

fn public_commands(command: &Command) -> impl Iterator<Item = &Command> {
    command
        .get_subcommands()
        .filter(|child| !child.is_hide_set())
}

fn closest_child<'a>(command: &'a Command, candidate: &str) -> Option<&'a Command> {
    let mut distances: Vec<_> = public_commands(command)
        .map(|child| (distance(candidate, child.get_name()), child))
        .collect();
    distances.sort_unstable_by_key(|&(edits, _)| edits);
    let &(edits, child) = distances.first()?;
    (edits <= 3 && distances.get(1).is_none_or(|&(next, _)| edits < next)).then_some(child)
}

/// Count the single-character edits that turn `left` into `right`.
fn distance(left: &str, right: &str) -> usize {
    let right: Vec<_> = right.chars().collect();
    let mut row: Vec<_> = (0..=right.len()).collect();
    for (index, left) in left.chars().enumerate() {
        let mut next = vec![index + 1];
        for (column, right) in right.iter().enumerate() {
            next.push(
                (row[column] + usize::from(left != *right))
                    .min(row[column + 1] + 1)
                    .min(next[column] + 1),
            );
        }
        row = next;
    }
    row[right.len()]
}

#[cfg(test)]
#[path = "_tests_/command_suggestion_tests.rs"]
mod command_suggestion_tests;
