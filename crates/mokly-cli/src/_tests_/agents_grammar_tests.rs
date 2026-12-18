//! Help and argument handling for the agents command group.

use crate::errors::Failure;
use crate::grammar::Cli;
use crate::parsing::{ParseError, parse};

#[test]
fn agents_help_lists_the_install_subcommand() {
    let help = help(&["mokly", "agents"]);
    insta::assert_snapshot!("agents_help", help);
}

#[test]
fn agents_install_help_lists_the_install_options() {
    let help = help(&["mokly", "agents", "install"]);
    insta::assert_snapshot!("agents_install_help", help);
}

#[test]
fn install_options_can_only_appear_once() {
    for (option, flags) in [
        ("--global", vec!["--global", "--global"]),
        ("--agent", vec!["--agent", "claude", "--agent=codex"]),
        ("--force", vec!["--force", "--force"]),
    ] {
        let mut arguments = vec!["mokly", "agents", "install"];
        arguments.extend(flags);
        arguments.push("--help");
        assert!(
            matches!(parsed(&arguments), Err(ParseError::Invalid(Failure::RepeatedOption { option: repeated })) if repeated == option),
            "{arguments:?}"
        );
    }
}

#[test]
fn agents_and_install_accept_both_version_flags() {
    for mut arguments in [vec!["mokly", "agents"], vec!["mokly", "agents", "install"]] {
        for flag in ["-v", "--version"] {
            arguments.push(flag);
            assert!(
                matches!(parsed(&arguments), Err(ParseError::Version)),
                "{arguments:?}"
            );
            arguments.pop();
        }
    }
}

fn help(command: &[&str]) -> String {
    let mut arguments = command.to_vec();
    arguments.push("--help");
    let Err(ParseError::Help(help)) = parsed(&arguments) else {
        panic!("expected help for {command:?}");
    };
    arguments.pop();
    arguments.push("-h");
    assert!(matches!(parsed(&arguments), Err(ParseError::Help(short)) if short == help));
    assert!(help.ends_with('\n') && !help.ends_with("\n\n"));
    help
}

fn parsed(arguments: &[&str]) -> Result<Cli, ParseError> {
    parse(
        &arguments
            .iter()
            .map(|argument| (*argument).into())
            .collect::<Vec<_>>(),
    )
}
