//! The public answer for the optional runtime configuration.

use serde::Serialize;
use utoipa::ToSchema;

/// The public configuration of optional API operations, and the switches and
/// the notice that the operator sets while the service runs.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Default, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Configuration)]
pub struct ConfigurationView {
    pub github: bool,
    pub google: bool,
    pub billing: bool,
    pub agent_logins: bool,
    pub branch_sandboxes: bool,
    #[schema(required, inline)]
    pub preview_password: Option<PreviewPassword>,
    /// Whether a person without an account can make one.
    pub sign_ups: bool,
    /// Whether a person can send a message to an agent or start a session with one.
    pub agent_messages: bool,
    /// The operator's notice to every signed-in person, or null.
    #[schema(required)]
    pub notice: Option<Notice>,
}

/// The public identity of the shared account that accepts a preview password.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct PreviewPassword {
    #[schema(format = Email)]
    pub account: String,
}

/// A short notice of the operator to every signed-in person.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = OperatorNotice)]
pub struct Notice {
    /// Changes with each new notice. The app keeps the closed notice closed until it changes.
    pub id: String,
    /// Plain text, never HTML.
    #[schema(min_length = 1, max_length = 280)]
    pub text: String,
    /// The color of the bar. Neutral is the inverted ink of the reader's scheme.
    pub color: NoticeColor,
    /// Whether a reader can close the notice.
    pub dismissible: bool,
}

/// The color of the operator's notice.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = OperatorNoticeColor)]
pub enum NoticeColor {
    Neutral,
    Blue,
    Green,
    Amber,
    Red,
}
