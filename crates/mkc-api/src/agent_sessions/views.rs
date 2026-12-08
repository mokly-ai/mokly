//! REST session, actor, and tagged event views.

use std::borrow::Cow;

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sessions::{
    AgentBranchRead, AgentSession, SessionActor, SessionEvent, SessionEventKind,
};
use serde::Serialize;
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};
use uuid::Uuid;

use crate::viewer::projection::{pull_request_url, pull_state};
use crate::viewer::views::PullState;

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentSession)]
pub(crate) struct AgentSessionView {
    pub(super) id: Uuid,
    #[schema(inline, format = Uuid)]
    pub(super) project_id: ProjectId,
    pub(super) agent_branch_id: Uuid,
    pub(super) branch: String,
    #[schema(required)]
    pub(super) title: Option<String>,
    pub(super) agent: SessionAgent,
    pub(super) starter: Actor,
    pub(super) created_at: DateTime<Utc>,
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    pub(super) last_sequence: i64,
    /// True when the reader of this request hid the session's tab.
    pub(super) hidden: bool,
}

impl AgentSessionView {
    /// The reader's view of a stored session, with whether this reader hid its tab.
    pub(super) fn new(row: AgentSession, hidden: bool) -> Self {
        Self {
            id: row.start.id,
            project_id: row.start.project_id,
            agent_branch_id: row.start.agent_branch_id,
            branch: row.branch,
            title: row.title,
            agent: row.start.agent,
            starter: row.start.starter.into(),
            created_at: row.start.created_at,
            last_sequence: row.last_sequence,
            hidden,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentBranch)]
pub(crate) struct AgentBranchView {
    id: Uuid,
    #[schema(inline, format = Uuid)]
    project_id: ProjectId,
    name: String,
    start_branch: String,
    creator: Actor,
    created_at: DateTime<Utc>,
    /// Whether the newest tip that GitHub reported for the branch's name, in
    /// the project's linked repository, names a commit.
    #[serde(rename = "onGitHub")]
    on_github: bool,
    /// The branch's pull request in the project's linked repository, or null.
    #[schema(required)]
    pull_request: Option<AgentBranchPullRequestView>,
}

impl From<AgentBranchRead> for AgentBranchView {
    fn from(read: AgentBranchRead) -> Self {
        let AgentBranchRead {
            branch,
            on_github,
            pull_request,
        } = read;
        Self {
            id: branch.id,
            project_id: branch.project_id,
            name: branch.name,
            start_branch: branch.start_branch,
            creator: branch.creator.into(),
            created_at: branch.created_at,
            on_github,
            pull_request: pull_request.map(|pull| {
                AgentBranchPullRequestView::new(
                    &pull.repository,
                    pull.number,
                    pull.open,
                    pull.merged,
                )
            }),
        }
    }
}

/// The pull request of an agent branch.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchPullRequest)]
pub(crate) struct AgentBranchPullRequestView {
    #[schema(minimum = 1)]
    number: i64,
    #[schema(inline)]
    state: PullState,
    /// The pull request on GitHub, with the repository's current name.
    #[schema(format = "uri")]
    url: String,
}

impl AgentBranchPullRequestView {
    /// The view of pull request `number` of `repository`, the repository's
    /// current `owner/name`.
    pub(crate) fn new(repository: &str, number: i64, open: bool, merged: bool) -> Self {
        Self {
            number,
            state: pull_state(open, merged),
            url: pull_request_url(repository, number),
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct AgentBranchCreated {
    pub(super) branch: AgentBranchView,
    pub(super) session: AgentSessionView,
}

/// A free branch name for the reader, which nothing reserves.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct AgentBranchNameSuggestion {
    /// A name of the form {login}/{city}-{suffix} that no agent branch of the project had
    /// when the API read it.
    pub(super) name: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionActor)]
pub(super) struct Actor {
    #[schema(inline, format = Uuid)]
    id: UserId,
    name: String,
}

impl From<SessionActor> for Actor {
    fn from(actor: SessionActor) -> Self {
        Self {
            id: actor.id,
            name: actor.name,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(transparent)]
pub(crate) struct AgentSessionEvent(EventFields);

#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
enum EventFields {
    Message {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        actor: Actor,
        #[serde(rename = "messageId")]
        message_id: Uuid,
        body: String,
    },
    Stop {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        actor: Actor,
    },
}

impl From<SessionEvent> for AgentSessionEvent {
    fn from(event: SessionEvent) -> Self {
        let SessionEvent {
            sequence,
            created_at,
            kind,
        } = event;
        Self(match kind {
            SessionEventKind::Message {
                actor,
                message_id,
                body,
            } => EventFields::Message {
                sequence,
                created_at,
                actor: actor.into(),
                message_id,
                body,
            },
            SessionEventKind::Stop { actor } => EventFields::Stop {
                sequence,
                created_at,
                actor: actor.into(),
            },
        })
    }
}

/// Utoipa leaves tagged enum variant properties open by default.
impl PartialSchema for AgentSessionEvent {
    fn schema() -> RefOr<Schema> {
        let mut schema = EventFields::schema();
        if let RefOr::T(Schema::OneOf(union)) = &mut schema {
            for variant in &mut union.items {
                if let RefOr::T(Schema::Object(object)) = variant {
                    object.additional_properties =
                        Some(Box::new(AdditionalProperties::FreeForm(false)));
                }
            }
        }
        schema
    }
}

impl ToSchema for AgentSessionEvent {
    fn name() -> Cow<'static, str> {
        Cow::Borrowed("AgentSessionEvent")
    }

    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        EventFields::schemas(schemas);
    }
}
