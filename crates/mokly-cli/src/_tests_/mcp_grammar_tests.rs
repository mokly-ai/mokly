//! The hidden MCP command: its own help, and no arguments of its own.

use std::ffi::OsString;

use crate::errors::Failure;
use crate::grammar::{Cli, Verb};
use crate::parsing::{ParseError, parse};

#[test]
fn mcp_has_its_own_help() {
    let Err(ParseError::Help(help)) = invocation(&["--help"]) else {
        panic!("expected the MCP help");
    };
    insta::assert_snapshot!(help);
}

#[test]
fn mcp_takes_no_argument() {
    assert!(matches!(
        invocation(&[]),
        Ok(Cli {
            command: Some(Verb::Mcp(_)),
            ..
        })
    ));
    let extra = invocation(&["extra"]);
    assert!(
        matches!(&extra, Err(ParseError::Invalid(Failure::UnknownOption { option })) if option == "extra"),
        "{extra:?}"
    );
}

fn invocation(arguments: &[&str]) -> Result<Cli, ParseError> {
    parse(
        &["mokly", "mcp"]
            .into_iter()
            .chain(arguments.iter().copied())
            .map(OsString::from)
            .collect::<Vec<_>>(),
    )
}
