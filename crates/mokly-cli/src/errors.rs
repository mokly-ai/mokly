//! Typed expected CLI failures.

use clap::Error;
use thiserror::Error;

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
        match self {
            Self::UnknownCommand { candidate } => format!("unknown command: {candidate}"),
            Self::UnknownOption { option } => format!("unknown option: {option}"),
            Self::ShortFlag { option } => format!("short flag cannot have trailing text: {option}"),
            Self::BooleanAssignment { option } => {
                format!("boolean option does not take a value: {option}")
            }
            Self::RepeatedOption { option } => format!("option cannot be repeated: {option}"),
            Self::SeparateHyphen { option } => {
                format!("{option} needs a value; use its assigned form for a value starting with -")
            }
            Self::StrictOutsideBuild => "--strict belongs to build or publish".into(),
            Self::SidecarEnvironment => "MOKLY_SIDECARS must be a positive integer".into(),
            Self::SidecarTimeoutEnvironment => {
                "Set MOKLY_SIDECAR_TIMEOUT_MS to an integer from 1 to 18446744073709551615".into()
            }
            Self::EndpointRequired => "publish requires --endpoint or MOKLY_ENDPOINT".into(),
            Self::EndpointInvalid => {
                "publish endpoint must be an HTTP(S) URL without credentials or a fragment".into()
            }
            Self::TokenRequired => "publish requires --token or MOKLY_TOKEN".into(),
            Self::TokenInvalid => "publish token must use the bearer-token grammar".into(),
            Self::ConnectEndpointRequired => "connect requires --endpoint or MOKLY_ENDPOINT".into(),
            Self::ConnectEndpointInvalid => "connect endpoint must be an https URL, or an http URL on a loopback host, without user information or a fragment".into(),
            Self::ConnectCodeRequired => "connect requires --code or MOKLY_CONNECT_CODE".into(),
            Self::ConnectCodeInvalid => "connect code must have 1 to 256 letters, digits, - or _".into(),
            Self::ConnectNameInvalid => "--name must contain a character other than a control character".into(),
            Self::ConnectHostName => "the host name could not be read; pass --name".into(),
            Self::Syntax { source } => syntax_detail(source),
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
