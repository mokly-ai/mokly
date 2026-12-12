//! Strict JSON bodies and session list and event cursors.

use std::collections::HashMap;
use std::result;

use mkc_domain::ids::ProjectId;
use mkc_domain::validation;
use mkc_domain::values::{AgentEffort, AgentModel};
use mkc_store_interface::agent_sessions::SessionKey;
use serde::{Deserialize, Deserializer};
use serde_json::json;
use utoipa::openapi::schema::{Object, ObjectBuilder, Type};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use crate::endpoints::{object, query_values};
use crate::error::{ApiError, Result};
use crate::operation::Operation;
use crate::pagination::parse_limit;
use crate::viewer::cursor::{self, Key, Scope};
use crate::viewer::input::valid_branch;

use super::branch_list::BranchListQuery;
use super::start_branches::StartBranchQuery;

const MAX_SEQUENCE: i64 = (1 << 53) - 1;

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreateAgentBranch {
    /// The branch to start from: a valid Git branch name of at most 255 UTF-8 bytes.
    #[schema(min_length = 1, max_length = 255)]
    pub(super) start_branch: String,
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub(super) message: String,
    /// Model of the composer. Defaults to opus.
    #[serde(default)]
    #[schema(required = false)]
    pub(super) model: AgentModel,
    /// Effort of the composer. Defaults to high.
    #[serde(default)]
    #[schema(required = false)]
    pub(super) effort: AgentEffort,
    /// A proposed branch name, such as the answer of suggestAgentBranchName. The start keeps
    /// it when it has the form {login}/{city}-{suffix}, with the caller's GitHub login in
    /// lower case, a city of the API's list and four characters from a to z and 0 to 9, and
    /// no agent branch of the project has it. Else the start makes a new name instead of
    /// refusing the request.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "proposed_name")]
    pub(super) name: Option<String>,
}

/// A present `name` must be a string: `null` is malformed, as every other non-string is.
fn proposed_name<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> result::Result<Option<String>, D::Error> {
    Ok(Some(String::deserialize(deserializer)?))
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct CreateAgentBranchSession {
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub(super) message: String,
    /// Model of the composer. Defaults to opus.
    #[serde(default)]
    #[schema(required = false)]
    pub(super) model: AgentModel,
    /// Effort of the composer. Defaults to high.
    #[serde(default)]
    #[schema(required = false)]
    pub(super) effort: AgentEffort,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct SendAgentSessionMessage {
    /// Non-empty after trimming whitespace.
    #[schema(min_length = 1)]
    pub(super) body: String,
    /// Model of the composer. Defaults to opus.
    #[serde(default)]
    #[schema(required = false)]
    pub(super) model: AgentModel,
    /// Effort of the composer. Defaults to high.
    #[serde(default)]
    #[schema(required = false)]
    pub(super) effort: AgentEffort,
}

pub(crate) enum Action {
    CreateBranch(CreateAgentBranch),
    SuggestName,
    CreateSession(Uuid, CreateAgentBranchSession),
    GetBranch(Uuid),
    ListBranches(BranchListQuery),
    IssueScreenGrant(Uuid),
    List(ListQuery),
    Get(Uuid),
    Events(Uuid, EventQuery),
    Send(Uuid, SendAgentSessionMessage),
    Stop(Uuid),
    ReportReader(Uuid),
    Hide(Uuid),
    Show(Uuid),
    StartBranches(StartBranchQuery),
}

impl Action {
    pub(crate) fn parse(
        operation: Operation,
        params: &HashMap<String, String>,
        bytes: &[u8],
        query: &str,
    ) -> Result<(ProjectId, Self)> {
        let id = |name: &str| path_id(params, name);
        let project = id("projectId")?.into();
        let action = match operation {
            Operation::CreateAgentBranch if query.is_empty() => {
                let input: CreateAgentBranch = object(bytes)?;
                if !validation::branch(&input.start_branch) || input.message.trim().is_empty() {
                    return Err(ApiError::ValidationFailed);
                }
                Self::CreateBranch(input)
            }
            Operation::CreateAgentBranchSession if query.is_empty() => {
                let input: CreateAgentBranchSession = object(bytes)?;
                if input.message.trim().is_empty() {
                    return Err(ApiError::ValidationFailed);
                }
                Self::CreateSession(id("branchId")?, input)
            }
            Operation::SendAgentSessionMessage if query.is_empty() => {
                let input: SendAgentSessionMessage = object(bytes)?;
                if input.body.trim().is_empty() {
                    return Err(ApiError::ValidationFailed);
                }
                Self::Send(id("sessionId")?, input)
            }
            Operation::ListAgentBranches if bytes.is_empty() => {
                Self::ListBranches(BranchListQuery::parse(project, query)?)
            }
            Operation::ListAgentSessions if bytes.is_empty() => {
                Self::List(ListQuery::parse(project, query)?)
            }
            Operation::ListAgentSessionEvents if bytes.is_empty() => {
                Self::Events(id("sessionId")?, EventQuery::parse(query)?)
            }
            Operation::ListStartBranches if bytes.is_empty() => {
                Self::StartBranches(StartBranchQuery::parse(project, query)?)
            }
            _ if bytes.is_empty() && query.is_empty() => match operation {
                Operation::GetAgentSession => Self::Get(id("sessionId")?),
                Operation::StopAgentSessionTurn => Self::Stop(id("sessionId")?),
                Operation::HideAgentSessionTab => Self::Hide(id("sessionId")?),
                Operation::ShowAgentSessionTab => Self::Show(id("sessionId")?),
                Operation::GetAgentBranch => Self::GetBranch(id("branchId")?),
                Operation::IssueScreenGrant => Self::IssueScreenGrant(id("branchId")?),
                Operation::ReportAgentBranchReader => Self::ReportReader(id("branchId")?),
                Operation::SuggestAgentBranchName => Self::SuggestName,
                _ => return Err(ApiError::ValidationFailed),
            },
            _ => return Err(ApiError::ValidationFailed),
        };
        Ok((project, action))
    }
}

/// Read the project and the agent branch of Open pull request, which takes
/// no body and no query.
pub(crate) fn pull_request_target(
    params: &HashMap<String, String>,
    bytes: &[u8],
    query: &str,
) -> Result<(ProjectId, Uuid)> {
    if !bytes.is_empty() || !query.is_empty() {
        return Err(ApiError::ValidationFailed);
    }
    Ok((
        path_id(params, "projectId")?.into(),
        path_id(params, "branchId")?,
    ))
}

/// Read a required UUID from the path parameters of an agent session route.
pub(super) fn path_id(params: &HashMap<String, String>, name: &str) -> Result<Uuid> {
    params
        .get(name)
        .and_then(|value| value.parse().ok())
        .ok_or(ApiError::ValidationFailed)
}

pub(crate) struct ListQuery {
    pub(super) scope: Scope,
    pub(super) branch: String,
    pub(super) after: Option<SessionKey>,
    pub(super) limit: usize,
}

impl ListQuery {
    fn parse(project: ProjectId, query: &str) -> Result<Self> {
        let mut fields = query_values(query)?;
        let branch = fields
            .remove("branch")
            .filter(|value| valid_branch(value))
            .ok_or(ApiError::ValidationFailed)?;
        let scope = Scope::AgentSessions(project, branch.clone());
        let after = match fields.remove("cursor") {
            Some(value) => match cursor::decode(&value, &scope)? {
                Key::AgentSession(key) => Some(key),
                _ => return Err(ApiError::ValidationFailed),
            },
            None => None,
        };
        let limit = fields
            .remove("limit")
            .map(|value| parse_limit(&value))
            .transpose()?
            .unwrap_or(50);
        if !fields.is_empty() {
            return Err(ApiError::ValidationFailed);
        }
        Ok(Self {
            scope,
            branch,
            after,
            limit,
        })
    }
}

#[derive(IntoParams)]
#[into_params(parameter_in = Query)]
pub(crate) struct EventQuery {
    /// Return events with a sequence strictly greater than this value.
    #[param(required = false, schema_with = after_schema)]
    pub(super) after: i64,
    #[param(required = false, schema_with = limit_schema)]
    pub(super) limit: usize,
}

impl EventQuery {
    fn parse(query: &str) -> Result<Self> {
        let mut fields = query_values(query)?;
        let after = match fields.remove("after") {
            Some(value) if !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_digit()) => {
                value
                    .parse::<i64>()
                    .ok()
                    .filter(|value| *value <= MAX_SEQUENCE)
                    .ok_or(ApiError::ValidationFailed)?
            }
            Some(_) => return Err(ApiError::ValidationFailed),
            None => 0,
        };
        let limit = fields
            .remove("limit")
            .map(|value| parse_limit(&value))
            .transpose()?
            .unwrap_or(50);
        if !fields.is_empty() {
            return Err(ApiError::ValidationFailed);
        }
        Ok(Self { after, limit })
    }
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
