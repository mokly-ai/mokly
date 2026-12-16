//! Strict JSON bodies and the event window query of the agent session routes. A present
//! optional field must hold its value: `null` is malformed, as every other wrong type is.

use mkc_domain::values::{AgentEffort, AgentModelId};
use serde::Deserialize;
use serde_json::json;
use utoipa::openapi::schema::{Object, ObjectBuilder, Type};
use utoipa::{IntoParams, ToSchema};

use crate::input::deserialize_present;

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
    /// Model of the composer, a model ID of the model list. Without it, the first message uses
    /// the model of the deployment's default choice, and the new session takes its agent.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub model: Option<AgentModelId>,
    /// Effort of the composer, one that the model list gives for the model. Without it, the
    /// message uses the nearest effort of its model for the effort of the default choice.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub effort: Option<AgentEffort>,
    /// A proposed branch name, such as the answer of suggestAgentBranchName. The start keeps
    /// it when it has the form {login}/{city}-{suffix}, with the caller's GitHub login in
    /// lower case, a city of the API's list and four characters from a to z and 0 to 9, and
    /// no agent branch of the project has it. Else the start makes a new name instead of
    /// refusing the request.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub name: Option<String>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateAgentBranchSession {
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub message: String,
    /// Model of the composer, a model ID of the model list. Without it, the first message uses
    /// the model of the deployment's default choice, and the new session takes its agent.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub model: Option<AgentModelId>,
    /// Effort of the composer, one that the model list gives for the model. Without it, the
    /// message uses the nearest effort of its model for the effort of the default choice.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub effort: Option<AgentEffort>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct SendAgentSessionMessage {
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub body: String,
    /// Model of the composer, a model ID of the model list that belongs to the session's
    /// agent. Without it, the message uses the default model of the session's agent.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub model: Option<AgentModelId>,
    /// Effort of the composer, one that the model list gives for the model. Without it, the
    /// message uses the nearest effort of its model for the effort of the default choice.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub effort: Option<AgentEffort>,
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
