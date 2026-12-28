//! Command options and the separate help for Connect.

use std::ffi::OsString;
use std::path::Path;

use clap::CommandFactory;

use crate::errors::Failure;
use crate::grammar::{Cli, Verb};
use crate::parsing::{ParseError, parse};

#[test]
fn connect_accepts_its_options_and_keeps_the_code_out_of_debug() {
    let cli = invocation(&[
        "--endpoint=https://host.example/exchange?a=b=c",
        "--code=-private-example",
        "--config",
        "nested/mokly.config.json",
        "--name",
        "build-box",
        "--debug-timings",
    ])
    .unwrap();
    assert!(!format!("{cli:?}").contains("private-example"));
    let Some(Verb::Connect(options)) = cli.command else {
        panic!("expected the Connect command");
    };
    assert_eq!(
        options.endpoint.as_deref(),
        Some("https://host.example/exchange?a=b=c")
    );
    assert_eq!(options.code.unwrap().expose(), "-private-example");
    assert_eq!(
        options.config.as_deref(),
        Some(Path::new("nested/mokly.config.json"))
    );
    assert_eq!(options.name.as_deref(), Some("build-box"));
    assert!(matches!(
        invocation(&["--version"]),
        Err(ParseError::Version)
    ));
}

#[test]
fn connect_rejects_repeated_empty_and_separate_hyphen_values() {
    for option in ["--endpoint", "--code", "--config", "--name"] {
        assert!(
            matches!(
                invocation(&[option, "one", &format!("{option}=two")]),
                Err(ParseError::Invalid(Failure::RepeatedOption { option: name })) if name == option
            ),
            "{option}"
        );
        assert!(
            matches!(
                invocation(&[&format!("{option}=")]),
                Err(ParseError::Invalid(Failure::Syntax { .. }))
            ),
            "{option}"
        );
        assert!(
            matches!(
                invocation(&[option, "-value"]),
                Err(ParseError::Invalid(Failure::SeparateHyphen { option: name })) if name == option
            ),
            "{option}"
        );
    }
}

#[test]
fn connect_has_its_own_help() {
    assert!(
        !Cli::command()
            .render_long_help()
            .to_string()
            .contains("connect")
    );
    let Err(ParseError::Help(help)) = invocation(&["--help"]) else {
        panic!("expected Connect help");
    };
    insta::assert_snapshot!(help);
}

fn invocation(options: &[&str]) -> Result<Cli, ParseError> {
    parse(
        &["mokly", "connect"]
            .into_iter()
            .chain(options.iter().copied())
            .map(OsString::from)
            .collect::<Vec<_>>(),
    )
}
