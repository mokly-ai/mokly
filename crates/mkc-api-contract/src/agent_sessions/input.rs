//! Strict JSON bodies and the event window query of the agent session routes.

use mkc_domain::values::{AgentEffort, AgentModel};
use serde::Deserialize;
use serde_json::json;
use utoipa::openapi::schema::{Object, ObjectBuilder, Type};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use super::context::AgentMessageContext;
use crate::input::deserialize_present;

/// The highest event sequence, the largest integer that JSON numbers keep exactly.
pub const MAX_SEQUENCE: i64 = (1 << 53) - 1;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateAgentBranch {
    /// The branch from which Mokly makes a new agent branch: a valid Git branch name of at most
    /// 255 UTF-8 bytes. Give exactly one of `startBranch` and `branch`.
    #[serde(default)]
    #[schema(required = false, nullable = false, min_length = 1, max_length = 255)]
    pub start_branch: Option<String>,
    /// An existing branch of the linked repository, other than its default branch, that becomes
    /// the agent branch: a valid Git branch name of at most 255 UTF-8 bytes. Its start branch is
    /// the default branch. Give exactly one of `startBranch` and `branch`.
    #[serde(default)]
    #[schema(required = false, nullable = false, min_length = 1, max_length = 255)]
    pub branch: Option<String>,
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
    /// What the stage showed at the send. A message without it has no context.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub context: Option<AgentMessageContext>,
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
    /// What the stage showed at the send. A message without it has no context.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub context: Option<AgentMessageContext>,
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
    /// What the stage showed at the send. A message without it has no context.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub context: Option<AgentMessageContext>,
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
