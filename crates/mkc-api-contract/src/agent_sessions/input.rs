//! Strict JSON bodies and the event window query of the agent session routes.

use std::result;

use mkc_domain::values::{AgentEffort, AgentModel};
use serde::{Deserialize, Deserializer};
use serde_json::json;
use utoipa::openapi::schema::{Object, ObjectBuilder, Type};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

/// The highest event sequence, the largest integer that JSON numbers keep exactly.
pub const MAX_SEQUENCE: i64 = (1 << 53) - 1;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateAgentBranch {
    /// The branch to start from: a valid Git branch name of at most 255 UTF-8 bytes.
    #[schema(min_length = 1, max_length = 255)]
    pub start_branch: String,
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub message: String,
    /// IDs of attachments in message order. Defaults to an empty list.
    #[serde(default)]
    #[schema(required = false)]
    pub attachments: Vec<Uuid>,
    /// Model of the composer. Defaults to opus.
    #[serde(default)]
    #[schema(required = false)]
    pub model: AgentModel,
    /// Effort of the composer. Defaults to high.
    #[serde(default)]
    #[schema(required = false)]
    pub effort: AgentEffort,
    /// A proposed branch name, such as the answer of suggestAgentBranchName. The start keeps
    /// it when it has the form {login}/{city}-{suffix}, with the caller's GitHub login in
    /// lower case, a city of the API's list and four characters from a to z and 0 to 9, and
    /// no agent branch of the project has it. Else the start makes a new name instead of
    /// refusing the request.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "proposed_name")]
    pub name: Option<String>,
}

/// A present `name` must be a string: `null` is malformed, as every other non-string is.
fn proposed_name<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> result::Result<Option<String>, D::Error> {
    Ok(Some(String::deserialize(deserializer)?))
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateAgentBranchSession {
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub message: String,
    /// IDs of attachments in message order. Defaults to an empty list.
    #[serde(default)]
    #[schema(required = false)]
    pub attachments: Vec<Uuid>,
    /// Model of the composer. Defaults to opus.
    #[serde(default)]
    #[schema(required = false)]
    pub model: AgentModel,
    /// Effort of the composer. Defaults to high.
    #[serde(default)]
    #[schema(required = false)]
    pub effort: AgentEffort,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct SendAgentSessionMessage {
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub body: String,
    /// IDs of attachments in message order. Defaults to an empty list.
    #[serde(default)]
    #[schema(required = false)]
    pub attachments: Vec<Uuid>,
    /// Model of the composer. Defaults to opus.
    #[serde(default)]
    #[schema(required = false)]
    pub model: AgentModel,
    /// Effort of the composer. Defaults to high.
    #[serde(default)]
    #[schema(required = false)]
    pub effort: AgentEffort,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(IntoParams)]
#[into_params(parameter_in = Query)]
pub struct EventQuery {
    /// Return events with a sequence strictly greater than this value.
    #[param(required = false, schema_with = after_schema)]
    pub after: i64,
    #[param(required = false, schema_with = limit_schema)]
    pub limit: usize,
}

fn after_schema() -> Object {
    ObjectBuilder::new()
        .schema_type(Type::Integer)
        .minimum(Some(0.0))
        .maximum(Some(MAX_SEQUENCE as f64))
        .default(Some(json!(0)))
        .build()
}

fn limit_schema() -> Object {
    ObjectBuilder::new()
        .schema_type(Type::Integer)
        .minimum(Some(1.0))
        .maximum(Some(100.0))
        .default(Some(json!(50)))
        .build()
}
