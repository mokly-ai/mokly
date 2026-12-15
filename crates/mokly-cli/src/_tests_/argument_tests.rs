//! Regression cases for strict argument forms and typed CLI errors.

use crate::errors::Failure;
use crate::grammar::Cli;
use crate::parsing::{ParseError, parse};
use crate::redaction::{Redactor, SafeText};

fn arguments(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| (*value).to_owned()).collect()
}

#[test]
fn misplaced_repeated_and_hyphen_value_options_fail() {
    for args in [
        vec!["mokly", "--base", "x", "build", "--no-changes"],
        vec!["mokly", "--config", "a", "build", "--config", "b"],
        vec!["mokly", "--base", "x", "build", "--base", "y"],
        vec!["mokly", "--debug-timings", "build", "--debug-timings"],
        vec!["mokly", "--sidecars", "2", "build", "--sidecars", "3"],
        vec!["mokly", "--watch", "serve", "--watch"],
        vec!["mokly", "build", "--out", "-"],
        vec!["mokly", "--config", "-"],
        vec!["mokly", "publish", "--token", "-"],
        vec!["mokly", "--help=false"],
        vec!["mokly", "--version=false"],
        vec!["mokly", "-V"],
        vec!["mokly", "serve", "-V"],
        vec!["mokly", "-h=x"],
        vec!["mokly", "-V=1"],
        vec!["mokly", "-Vx"],
        vec!["mokly", "-v=x"],
        vec!["mokly", "-vx"],
        vec!["mokly", "-hx"],
        vec!["mokly", "build", "--config=a", "--config=b"],
        vec!["mokly", "--help", "-h"],
    ] {
        assert!(
            matches!(parse(&arguments(&args)), Err(ParseError::Invalid(_))),
            "accepted {args:?}"
        );
    }
    for args in [
        vec!["mokly", "--config=-"],
        vec!["mokly", "build", "--out=-"],
        vec!["mokly", "publish", "--token=-"],
    ] {
        assert!(parse(&arguments(&args)).is_ok());
    }
}

#[test]
fn strict_uses_the_command_position_not_an_option_value() {
    for args in [
        vec!["mokly", "serve", "--config", "build", "--strict"],
        vec!["mokly", "--config", "publish", "--strict"],
    ] {
        assert!(matches!(
            parse(&arguments(&args)),
            Err(ParseError::Invalid(Failure::StrictOutsideBuild))
        ));
    }
}

fn parse_args<const N: usize>(values: [&str; N]) -> Result<Cli, ParseError> {
    parse(&arguments(&values))
}

#[test]
fn host_origin_is_a_serve_only_value_option() {
    for args in [
        vec!["mokly", "--host-origin", "https://host.example"],
        vec!["mokly", "serve", "--host-origin=mokly-app://desktop"],
    ] {
        assert!(parse(&arguments(&args)).is_ok(), "rejected {args:?}");
    }
    for value in ["", "null", "https://host.example/"] {
        let result = parse_args(["mokly", "serve", &format!("--host-origin={value}")]);
        assert!(
            matches!(result, Err(ParseError::Invalid(Failure::Syntax { source }))
                if source.kind() == clap::error::ErrorKind::ValueValidation),
            "expected invalid host origin: {value:?}"
        );
    }
    let Err(ParseError::Invalid(failure)) = parse_args(["mokly", "serve", "--host-origin=null"])
    else {
        panic!("expected an invalid host origin");
    };
    assert_eq!(
        Redactor::default().redact(&failure.message()),
        "invalid value 'null' for '--host-origin <ORIGIN>': host origin must have the form \
         scheme://host[:port] and must not be a file: origin"
    );
    let Err(ParseError::Invalid(failure)) =
        parse_args(["mokly", "serve", "--host-origin=https://*"])
    else {
        panic!("expected an invalid wildcard host origin");
    };
    assert_eq!(
        Redactor::default().redact(&failure.message()),
        "invalid value 'https://*' for '--host-origin <ORIGIN>': host origin must not have * in its host"
    );
    let separator = match parse_args(["mokly", "serve", "--host-origin=https://a.example%3Bb"]) {
        Err(ParseError::Invalid(failure)) => Redactor::default().redact(&failure.message()),
        _ => SafeText::default(),
    };
    assert_eq!(
        separator,
        "invalid value 'https://a.example%3Bb' for '--host-origin <ORIGIN>': host origin must not \
         have ; or , in its host"
    );
    for command in ["build", "publish", "connect"] {
        let result = parse_args(["mokly", command, "--host-origin", "https://host.example"]);
        assert!(
            matches!(
                result,
                Err(ParseError::Invalid(Failure::UnknownOption { option }))
                    if option == "--host-origin"
            ),
            "{command}"
        );
    }
    assert!(
        matches!(
            parse_args(["mokly", "--host-origin", "https://host.example", "--host-origin=mokly-app://desktop"]),
            Err(ParseError::Invalid(Failure::RepeatedOption { option })) if option == "--host-origin"
        ),
        "repeated --host-origin must use the preflight diagnostic"
    );
    assert!(
        matches!(
            parse_args(["mokly", "serve", "--host-origin", "-host.example"]),
            Err(ParseError::Invalid(Failure::SeparateHyphen { option })) if option == "--host-origin"
        ),
        "separate hyphen value must use the preflight diagnostic"
    );
}
