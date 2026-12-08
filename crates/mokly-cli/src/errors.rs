//! Typed expected CLI failures.

use std::borrow::Cow;

use clap::Error;
use thiserror::Error;

use crate::redaction::Message;

/// Invalid command input.
#[derive(Debug, Error)]
pub enum Failure {
    /// Unknown public verb.
    #[error("[mokly/cli-invalid] unknown command: {candidate}")]
    UnknownCommand {
        /// Typed command candidate.
        candidate: String,
    },
    /// Unknown option for this command.
    #[error("[mokly/cli-invalid] unknown option: {option}")]
    UnknownOption {
        /// Typed option.
        option: String,
    },
    /// A short flag has trailing text or an assignment.
    #[error("[mokly/cli-invalid] short flag cannot have trailing text: {option}")]
    ShortFlag {
        /// Rejected flag spelling.
        option: String,
    },
    /// A boolean option has an assigned value.
    #[error("[mokly/cli-invalid] boolean option does not take a value: {option}")]
    BooleanAssignment {
        /// Rejected option.
        option: String,
    },
    /// An option was repeated.
    #[error("[mokly/cli-invalid] option cannot be repeated: {option}")]
    RepeatedOption {
        /// Repeated option name.
        option: String,
    },
    /// A separate option value begins with a hyphen.
    #[error(
        "[mokly/cli-invalid] {option} needs a value; use its assigned form for a value starting with -"
    )]
    SeparateHyphen {
        /// Option whose value is missing.
        option: String,
    },
    /// Strict mode is unavailable for Serve.
    #[error("[mokly/cli-invalid] --strict belongs to build or publish")]
    StrictOutsideBuild,
    /// Invalid environment sidecar override.
    #[error("[mokly/cli-invalid] MOKLY_SIDECARS must be a positive integer")]
    SidecarEnvironment,
    /// Invalid environment request deadline.
    #[error(
        "[mokly/cli-invalid] Set MOKLY_SIDECAR_TIMEOUT_MS to an integer from 1 to 18446744073709551615"
    )]
    SidecarTimeoutEnvironment,
    /// No publication endpoint was supplied.
    #[error("[mokly/cli-invalid] publish requires --endpoint or MOKLY_ENDPOINT")]
    EndpointRequired,
    /// Invalid publication endpoint.
    #[error(
        "[mokly/cli-invalid] publish endpoint must be an HTTP(S) URL without credentials or a fragment"
    )]
    EndpointInvalid,
    /// No publication credential was supplied.
    #[error("[mokly/cli-invalid] publish requires --token or MOKLY_TOKEN")]
    TokenRequired,
    /// Invalid bearer credential.
    #[error("[mokly/cli-invalid] publish token must use the bearer-token grammar")]
    TokenInvalid,
    /// No Connect exchange endpoint was supplied.
    #[error("[mokly/cli-invalid] connect requires --endpoint or MOKLY_ENDPOINT")]
    ConnectEndpointRequired,
    /// The exchange endpoint is not permitted.
    #[error(
        "[mokly/cli-invalid] connect endpoint must be an https URL, or an http URL on a loopback host, without user information or a fragment"
    )]
    ConnectEndpointInvalid,
    /// No one-use code was supplied.
    #[error("[mokly/cli-invalid] connect requires --code or MOKLY_CONNECT_CODE")]
    ConnectCodeRequired,
    /// The code breaks the one-use credential grammar.
    #[error("[mokly/cli-invalid] connect code must have 1 to 256 letters, digits, - or _")]
    ConnectCodeInvalid,
    /// The cleaned machine label has no text.
    #[error("[mokly/cli-invalid] --name must contain a character other than a control character")]
    ConnectNameInvalid,
    /// No host name could be read to provide a label.
    #[error("[mokly/cli-invalid] the host name could not be read; pass --name")]
    ConnectHostName,
    /// Another clap grammar or value error.
    #[error("[mokly/cli-invalid] {}", syntax_detail(.source))]
    Syntax {
        /// Original typed parser error.
        source: Error,
    },
}

impl Failure {
    /// Human detail without the stable protocol prefix.
    pub fn detail(&self) -> String {
        let (before, input, after) = self.parts();
        format!("{before}{}{after}", input.unwrap_or_default())
    }

    /// The detail as a message: Mokly's fixed copy, and as input the typed
    /// command or option, or the clap text of a syntax failure, which echoes
    /// the raw input.
    pub fn message(&self) -> Message {
        let (before, input, after) = self.parts();
        let message = Message::new().fixed(before);
        match input {
            Some(input) => message.input(input),
            None => message,
        }
        .fixed(after)
    }

    /// Return the fixed copy before the input, the input, and the fixed copy
    /// after it.
    fn parts(&self) -> (&'static str, Option<Cow<'_, str>>, &'static str) {
        match self {
            Self::UnknownCommand { candidate } => ("unknown command: ", Some(candidate.into()), ""),
            Self::UnknownOption { option } => ("unknown option: ", Some(option.into()), ""),
            Self::ShortFlag { option } => (
                "short flag cannot have trailing text: ",
                Some(option.into()),
                "",
            ),
            Self::BooleanAssignment { option } => (
                "boolean option does not take a value: ",
                Some(option.into()),
                "",
            ),
            Self::RepeatedOption { option } => {
                ("option cannot be repeated: ", Some(option.into()), "")
            }
            Self::SeparateHyphen { option } => (
                "",
                Some(option.into()),
                " needs a value; use its assigned form for a value starting with -",
            ),
            Self::Syntax { source } => ("", Some(syntax_detail(source).into()), ""),
            Self::StrictOutsideBuild => ("--strict belongs to build or publish", None, ""),
            Self::SidecarEnvironment => ("MOKLY_SIDECARS must be a positive integer", None, ""),
            Self::SidecarTimeoutEnvironment => (
                "Set MOKLY_SIDECAR_TIMEOUT_MS to an integer from 1 to 18446744073709551615",
                None,
                "",
            ),
            Self::EndpointRequired => ("publish requires --endpoint or MOKLY_ENDPOINT", None, ""),
            Self::EndpointInvalid => (
                "publish endpoint must be an HTTP(S) URL without credentials or a fragment",
                None,
                "",
            ),
            Self::TokenRequired => ("publish requires --token or MOKLY_TOKEN", None, ""),
            Self::TokenInvalid => ("publish token must use the bearer-token grammar", None, ""),
            Self::ConnectEndpointRequired => {
                ("connect requires --endpoint or MOKLY_ENDPOINT", None, "")
            }
            Self::ConnectEndpointInvalid => (
                "connect endpoint must be an https URL, or an http URL on a loopback host, without user information or a fragment",
                None,
                "",
            ),
            Self::ConnectCodeRequired => {
                ("connect requires --code or MOKLY_CONNECT_CODE", None, "")
            }
            Self::ConnectCodeInvalid => (
                "connect code must have 1 to 256 letters, digits, - or _",
                None,
                "",
            ),
            Self::ConnectNameInvalid => (
                "--name must contain a character other than a control character",
                None,
                "",
            ),
            Self::ConnectHostName => ("the host name could not be read; pass --name", None, ""),
        }
    }
}

fn syntax_detail(source: &Error) -> String {
    source
        .to_string()
        .lines()
        .next()
        .unwrap_or("invalid command")
        .trim_start_matches("error: ")
        .to_owned()
}
