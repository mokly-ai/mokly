//! Typed expected CLI failures.

use std::borrow::Cow;

use clap::Error;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use thiserror::Error;

use crate::command_suggestion::CommandText;
use crate::redaction::Message;
use crate::value_choices::ValueChoices;

/// Invalid command input.
#[derive(Debug, Error)]
pub enum Failure {
    /// Unknown public verb.
    #[error("[mokly/cli-invalid] unknown command: {candidate}")]
    UnknownCommand {
        /// Typed command candidate.
        candidate: String,
        /// A public command or group help selected by the parser.
        suggestion: Option<CommandText>,
    },
    /// A public group needs a subcommand.
    #[error("[mokly/cli-invalid] {detail}")]
    MissingCommand {
        /// The group and its available commands.
        detail: CommandText,
        /// A public command or group help.
        suggestion: CommandText,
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
    /// No origin was supplied for the host command.
    #[cfg(unix)]
    #[error("[mokly/cli-invalid] host requires --host-origin")]
    HostOriginRequired,
    /// No state folder was supplied for the host command.
    #[cfg(unix)]
    #[error("[mokly/cli-invalid] host requires --state")]
    HostStateRequired,
    /// The host state folder is not an absolute path.
    #[cfg(unix)]
    #[error("[mokly/cli-invalid] --state must be an absolute path")]
    HostStateAbsolute,
    /// Another clap grammar or value error.
    #[error("[mokly/cli-invalid] {}", syntax_detail(.source))]
    Syntax {
        /// Original typed parser error.
        source: Error,
    },
}

impl Failure {
    /// The detail without the stable protocol prefix, as a message: Mokly's
    /// fixed copy, and as input the typed command or option, or the clap text
    /// of a syntax failure, which echoes the raw input. An invalid option
    /// value ends with the accepted values.
    pub fn message(&self) -> Message {
        let detail = self.detail();
        match self.choices() {
            Some(choices) => detail
                .fixed(fixed!(" [possible values: "))
                .computed(&choices)
                .fixed(fixed!("]")),
            None => detail,
        }
    }

    /// The accepted values of an option whose given value is not one of them.
    pub(crate) fn choices(&self) -> Option<ValueChoices> {
        match self {
            Self::Syntax { source } => ValueChoices::of(source),
            _ => None,
        }
    }

    /// The message without the accepted values of an invalid option value.
    pub(crate) fn detail(&self) -> Message {
        let (before, input, after): (Fixed, Option<Cow<'_, str>>, Fixed) = match self {
            Self::UnknownCommand { candidate, .. } => (
                fixed!("unknown command: "),
                Some(candidate.into()),
                fixed!(""),
            ),
            Self::MissingCommand { detail, .. } => return Message::new().computed(detail),
            Self::UnknownOption { option } => {
                (fixed!("unknown option: "), Some(option.into()), fixed!(""))
            }
            Self::ShortFlag { option } => (
                fixed!("short flag cannot have trailing text: "),
                Some(option.into()),
                fixed!(""),
            ),
            Self::BooleanAssignment { option } => (
                fixed!("boolean option does not take a value: "),
                Some(option.into()),
                fixed!(""),
            ),
            Self::RepeatedOption { option } => (
                fixed!("option cannot be repeated: "),
                Some(option.into()),
                fixed!(""),
            ),
            Self::SeparateHyphen { option } => (
                fixed!(""),
                Some(option.into()),
                fixed!(" needs a value; use its assigned form for a value starting with -"),
            ),
            Self::Syntax { source } => (fixed!(""), Some(syntax_line(source).into()), fixed!("")),
            Self::StrictOutsideBuild => (
                fixed!("--strict belongs to build or publish"),
                None,
                fixed!(""),
            ),
            Self::SidecarEnvironment => (
                fixed!("MOKLY_SIDECARS must be a positive integer"),
                None,
                fixed!(""),
            ),
            Self::SidecarTimeoutEnvironment => (
                fixed!("Set MOKLY_SIDECAR_TIMEOUT_MS to an integer from 1 to 18446744073709551615"),
                None,
                fixed!(""),
            ),
            Self::EndpointRequired => (
                fixed!("publish requires --endpoint or MOKLY_ENDPOINT"),
                None,
                fixed!(""),
            ),
            Self::EndpointInvalid => (
                fixed!("publish endpoint must be an HTTP(S) URL without credentials or a fragment"),
                None,
                fixed!(""),
            ),
            Self::TokenRequired => (
                fixed!("publish requires --token or MOKLY_TOKEN. Run mokly login."),
                None,
                fixed!(""),
            ),
            Self::TokenInvalid => (
                fixed!("publish token must use the bearer-token grammar"),
                None,
                fixed!(""),
            ),
            Self::ConnectEndpointRequired => (
                fixed!("connect requires --endpoint or MOKLY_ENDPOINT"),
                None,
                fixed!(""),
            ),
            Self::ConnectEndpointInvalid => (
                fixed!(
                    "connect endpoint must be an https URL, or an http URL on a loopback host, without user information or a fragment"
                ),
                None,
                fixed!(""),
            ),
            Self::ConnectCodeRequired => (
                fixed!("connect requires --code or MOKLY_CONNECT_CODE"),
                None,
                fixed!(""),
            ),
            Self::ConnectCodeInvalid => (
                fixed!("connect code must have 1 to 256 letters, digits, - or _"),
                None,
                fixed!(""),
            ),
            Self::ConnectNameInvalid => (
                fixed!("--name must contain a character other than a control character"),
                None,
                fixed!(""),
            ),
            Self::ConnectHostName => (
                fixed!("the host name could not be read; pass --name"),
                None,
                fixed!(""),
            ),
            #[cfg(unix)]
            Self::HostOriginRequired => (fixed!("host requires --host-origin"), None, fixed!("")),
            #[cfg(unix)]
            Self::HostStateRequired => (fixed!("host requires --state"), None, fixed!("")),
            #[cfg(unix)]
            Self::HostStateAbsolute => {
                (fixed!("--state must be an absolute path"), None, fixed!(""))
            }
        };
        let message = Message::new().fixed(before);
        match input {
            Some(input) => message.input(input),
            None => message,
        }
        .fixed(after)
    }
}

fn syntax_detail(source: &Error) -> String {
    let mut detail = syntax_line(source);
    if let Some(choices) = ValueChoices::of(source) {
        detail.push_str(&format!(" [possible values: {choices}]"));
    }
    detail
}

fn syntax_line(source: &Error) -> String {
    source
        .to_string()
        .lines()
        .next()
        .unwrap_or("invalid command")
        .trim_start_matches("error: ")
        .to_owned()
}
