//! Check the hidden Host grammar and its required settings.

use clap::CommandFactory;

use crate::errors::Failure;
use crate::grammar::{Cli, Verb};
use crate::host::settings::Settings;
use crate::parsing::{ParseError, parse};

#[test]
fn host_requires_an_origin_and_an_absolute_state_folder() {
    for (options, expected) in [
        (
            &["--state", "/state"][..],
            "[mokly/cli-invalid] host requires --host-origin",
        ),
        (
            &["--host-origin", "app://example"][..],
            "[mokly/cli-invalid] host requires --state",
        ),
        (
            &["--host-origin", "app://example", "--state", "relative"][..],
            "[mokly/cli-invalid] --state must be an absolute path",
        ),
    ] {
        let Some(Verb::Host(host)) = invocation(options).unwrap().command else {
            panic!("expected the Host command");
        };
        assert_eq!(Settings::new(&host).unwrap_err().to_string(), expected);
    }
}

#[test]
fn host_rejects_invalid_origins_and_state_option_forms() {
    let Err(ParseError::Invalid(failure)) =
        invocation(&["--host-origin", "file://folder", "--state", "/state"])
    else {
        panic!("expected an invalid host origin");
    };
    assert_eq!(
        failure.to_string(),
        "[mokly/cli-invalid] invalid value 'file://folder' for '--host-origin <ORIGIN>': host origin must have the form scheme://host[:port] and must not be a file: origin",
    );
    assert!(matches!(
        invocation(&["--state", "/state", "--state=/other"]),
        Err(ParseError::Invalid(Failure::RepeatedOption { option })) if option == "--state"
    ));
    assert!(matches!(
        invocation(&["--state", "-value"]),
        Err(ParseError::Invalid(Failure::SeparateHyphen { option })) if option == "--state"
    ));
    for option in ["--state=", "--config="] {
        assert!(matches!(
            invocation(&[option]),
            Err(ParseError::Invalid(Failure::Syntax { .. }))
        ));
    }
}

#[test]
fn host_has_its_own_help() {
    let top_level = Cli::command().render_long_help().to_string();
    assert!(
        !top_level
            .lines()
            .any(|line| line.split_whitespace().next() == Some("host"))
    );
    let Err(ParseError::Help(help)) = invocation(&["--help"]) else {
        panic!("expected Host help");
    };
    insta::assert_snapshot!(help);
    assert!(
        invocation(&[
            "--host-origin",
            "app://example",
            "--state",
            "/state",
            "--debug-timings",
        ])
        .unwrap()
        .common()
        .debug_timings
    );
}

fn invocation(options: &[&str]) -> Result<Cli, ParseError> {
    parse(
        &["mokly", "host"]
            .into_iter()
            .chain(options.iter().copied())
            .map(str::to_owned)
            .collect::<Vec<_>>(),
    )
}
