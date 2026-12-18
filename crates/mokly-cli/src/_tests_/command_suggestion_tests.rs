//! Public command hints from the parser through terminal formatting.

use crate::errors::Failure;
use crate::output::{Mode, Style};
use crate::parsing::{ParseError, parse};
use crate::redaction::Redactor;

#[test]
fn mistyped_commands_suggest_a_public_command_that_runs() {
    let cases: &[(&[&str], &str, &str)] = &[
        (&["agnets", "install"], "agnets", "mokly agents install"),
        (&["agents", "instal"], "instal", "mokly agents install"),
        (&["agnets", "instal"], "agnets", "mokly agents install"),
        (&["agnets"], "agnets", "mokly agents --help"),
        (&["agents", "unrelated"], "unrelated", "mokly agents --help"),
        (&["bulid"], "bulid", "mokly build"),
    ];
    let redactor = Redactor::collect(&[], Some("install"));
    for &(arguments, candidate, suggestion) in cases {
        let failure = parse_failure(arguments);
        assert_eq!(
            style(Mode::Rich).failure(&failure, &redactor),
            format!(
                "✖ Unknown command \"{candidate}\".  [mokly/cli-invalid]\n  Run `{suggestion}`.\n"
            ),
            "{arguments:?}"
        );
    }
}

#[test]
fn a_bare_group_names_the_required_subcommand() {
    let failure = parse_failure(&["agents"]);
    let redactor = Redactor::collect(&[], Some("install"));
    assert_eq!(
        style(Mode::Rich).failure(&failure, &redactor),
        concat!(
            "✖ The command could not be understood.  [mokly/cli-invalid]\n",
            "  mokly agents needs a command: install.\n",
            "  Run `mokly agents install`.\n",
        )
    );
    assert_eq!(
        style(Mode::Plain).failure(&failure, &redactor),
        "[mokly/cli-invalid] mokly agents needs a command: install.\n"
    );
}

fn parse_failure(arguments: &[&str]) -> Failure {
    let arguments: Vec<_> = ["mokly"]
        .into_iter()
        .chain(arguments.iter().copied())
        .map(String::from)
        .collect();
    let Err(ParseError::Invalid(failure)) = parse(&arguments) else {
        panic!("expected invalid arguments: {arguments:?}");
    };
    failure
}

fn style(mode: Mode) -> Style {
    Style {
        mode,
        color: false,
        ascii: false,
        columns: 100,
    }
}
