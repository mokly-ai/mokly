//! Help and argument handling for the skills command group.

use crate::errors::Failure;
use crate::grammar::Cli;
use crate::parsing::{ParseError, parse};

#[test]
fn skills_help_lists_the_install_subcommand() {
    let help = help(&["mokly", "skills"]);
    insta::assert_snapshot!("skills_help", help);
}

#[test]
fn skills_install_help_lists_the_install_options() {
    let help = help(&["mokly", "skills", "install"]);
    insta::assert_snapshot!("skills_install_help", help);
}

#[test]
fn install_options_can_only_appear_once() {
    for (option, flags) in [
        ("--global", vec!["--global", "--global"]),
        ("--agent", vec!["--agent", "claude", "--agent=codex"]),
        ("--skill", vec!["--skill", "mokly", "--skill=mokly"]),
        ("--force", vec!["--force", "--force"]),
    ] {
        let mut arguments = vec!["mokly", "skills", "install"];
        arguments.extend(flags);
        arguments.push("--help");
        assert!(
            matches!(parsed(&arguments), Err(ParseError::Invalid(Failure::RepeatedOption { option: repeated })) if repeated == option),
            "{arguments:?}"
        );
    }
}

#[test]
fn skills_and_install_accept_both_version_flags() {
    for mut arguments in [vec!["mokly", "skills"], vec!["mokly", "skills", "install"]] {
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
