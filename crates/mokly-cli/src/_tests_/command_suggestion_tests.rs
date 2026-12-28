//! Public command hints from the parser through terminal formatting.

use std::ffi::OsString;

use crate::errors::Failure;
use crate::output::{Mode, Style};
use crate::parsing::{ParseError, parse};
use crate::redaction::Redactor;

#[test]
fn mistyped_commands_suggest_a_public_command_that_runs() {
    let cases: &[(&[&str], &str, &str)] = &[
        (&["skils", "install"], "skils", "mokly skills install"),
        (&["skills", "instal"], "instal", "mokly skills install"),
        (&["skils", "instal"], "skils", "mokly skills install"),
        (&["skils"], "skils", "mokly skills --help"),
        (&["skills", "unrelated"], "unrelated", "mokly skills --help"),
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
    let failure = parse_failure(&["skills"]);
    let redactor = Redactor::collect(&[], Some("install"));
    assert_eq!(
        style(Mode::Rich).failure(&failure, &redactor),
        concat!(
            "✖ The command could not be understood.  [mokly/cli-invalid]\n",
            "  mokly skills needs a command: install.\n",
            "  Run `mokly skills install`.\n",
        )
    );
    assert_eq!(
        style(Mode::Plain).failure(&failure, &redactor),
        "[mokly/cli-invalid] mokly skills needs a command: install.\n"
    );
}

fn parse_failure(arguments: &[&str]) -> Failure {
    let arguments: Vec<_> = ["mokly"]
        .into_iter()
        .chain(arguments.iter().copied())
        .map(OsString::from)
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
