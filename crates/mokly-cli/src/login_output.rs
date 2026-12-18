//! Login status and errors with fixed copy kept outside secret redaction.

use mokly_login::{Error, Login, Operation, Receiver, Refusal};
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use crate::codes::Code;
use crate::output::Style;
use crate::redaction::{Message, Redactor, SafeText};

/// Status for one receiver. Only include metadata that the receiver supplied.
pub fn status(receiver: &Receiver, login: Option<&Login>, redactor: &Redactor) -> SafeText {
    let mut output = Message::new();
    if let Some(login) = login {
        output = output
            .fixed(fixed!("Receiver: "))
            .input(receiver)
            .fixed(fixed!("\nScopes: "))
            .input(login.scope())
            .fixed(fixed!("\n"));
        if let Some(account) = login.account() {
            output = output
                .fixed(fixed!("Account: "))
                .input(account)
                .fixed(fixed!("\n"));
        }
        if let Some(end) = login.login_expires_at() {
            output = output
                .fixed(fixed!("Expires: "))
                .input(end)
                .fixed(fixed!("\n"));
        }
    } else {
        output = output
            .fixed(fixed!("No stored login for "))
            .input(receiver)
            .fixed(fixed!(".\n"));
    }
    redactor.redact(&output)
}

/// Present a local option or login error through the selected reporter.
pub fn failure(error: &Error, style: &Style, redactor: &Redactor) -> SafeText {
    let code = match error {
        Error::Endpoint => Code::CliInvalid,
        _ => Code::LoginFailed,
    };
    style.error(code, detail(error), redactor)
}

/// One warning when the receiver could not revoke a locally removed login.
pub fn revoke_warning(error: &Error, style: &Style, redactor: &Redactor) -> SafeText {
    redactor.redact(
        &Message::new()
            .fixed(style.mode.warning_prefix())
            .fixed(fixed!("The receiver did not revoke the login. "))
            .append(detail(error))
            .fixed(fixed!("\n")),
    )
}

fn detail(error: &Error) -> Message {
    let message = Message::new();
    match error {
        Error::Transport(operation) => message
            .fixed(operation_name(*operation))
            .fixed(fixed!(" could not reach the receiver.")),
        Error::Response(operation) => message
            .fixed(operation_name(*operation))
            .fixed(fixed!(" returned an invalid response.")),
        Error::Http { operation, status } => message
            .fixed(operation_name(*operation))
            .fixed(fixed!(" failed with HTTP "))
            .computed(*status)
            .fixed(fixed!(".")),
        Error::Refused { operation, reason } => message
            .fixed(operation_name(*operation))
            .fixed(fixed!(" failed ("))
            .computed(OAuthReason(*reason))
            .fixed(fixed!(").")),
        Error::Authorization(error) => message
            .fixed(fixed!("Authorization failed ("))
            .input(error)
            .fixed(fixed!(").")),
        Error::Endpoint => fixed!(
            "Use an absolute HTTPS receiver URL without credentials or a fragment. HTTP is allowed for loopback IP addresses and localhost."
        )
        .into(),
        Error::DiscoveryEndpoint => fixed!(
            "OAuth discovery returned an invalid endpoint URL. Use HTTPS for remote endpoints."
        )
        .into(),
        Error::ConfigurationDirectory => {
            fixed!("The user configuration directory could not be found.").into()
        }
        Error::Store => fixed!("The local login store could not be read or updated.").into(),
        Error::Issuer => {
            fixed!("The OAuth discovery issuer differs from the receiver origin.").into()
        }
        Error::Random => fixed!("The system could not create the OAuth proof.").into(),
        Error::Loopback => fixed!("The browser callback connection failed.").into(),
        Error::Input => fixed!("The terminal did not provide a sign-in code.").into(),
        Error::Cancelled => fixed!("Sign-in was cancelled.").into(),
    }
}

struct OAuthReason(Refusal);

impl std::fmt::Display for OAuthReason {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        self.0.fmt(formatter)
    }
}

impl crate::redaction::Computed for OAuthReason {}

fn operation_name(operation: Operation) -> Fixed {
    match operation {
        Operation::Discovery => fixed!("OAuth discovery"),
        Operation::Exchange => fixed!("Code exchange"),
        Operation::Refresh => fixed!("Login refresh"),
        Operation::Revoke => fixed!("Login revoke"),
    }
}
