//! Public context carried by conflict and precondition responses.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{BuildId, ProjectId, PublicationId};
use mkc_domain::values::Plan;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::agent_sessions::busy_session::BusyAgentSession;
use crate::agent_sessions::views::AgentBranchView;

/// Current version of a resource after an optimistic concurrency failure.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VersionConflict {
    /// Version the client must read before submitting a new mutation.
    #[schema(minimum = 1)]
    pub current_version: i64,
}

/// Project already using the requested repository/config identity.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DuplicateProject {
    /// Project the caller can open instead of creating another.
    #[schema(value_type = Uuid)]
    pub existing_project_id: ProjectId,
}

/// The plan that includes a feature the workspace's current plan lacks.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlanRequired {
    /// Plan the workspace must be on for the refused write.
    pub required_plan: Plan,
    /// Stable kebab-case name of the gated feature, for example "private-projects".
    pub feature: String,
}

/// The session allowance of a workspace that cannot start more sandbox time.
#[derive(Clone, Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentMinutesSpent {
    /// Plan whose session minutes are spent.
    pub plan: Plan,
    /// Time when the allowance resets.
    pub resets_at: DateTime<Utc>,
    /// Included session minutes in the spent allowance.
    #[schema(minimum = 0)]
    pub minutes: i64,
}

/// The login and billing facts of a message for which no login is available.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentLoginRequired {
    /// The workspace's current plan.
    pub plan: Plan,
    /// True if Mokly serves credits and the payer has used the available credits.
    pub credits_spent: bool,
    /// The Team renewal when its credits are spent.
    #[schema(required)]
    pub resets_at: Option<DateTime<Utc>>,
}

/// The busy branches whose sandboxes hold both places of a workspace's limit of two.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct AgentSandboxLimit {
    /// One row for each busy branch that the caller can read, oldest branch first.
    pub branches: Vec<BusyAgentBranch>,
}

/// A branch whose sandbox starts, runs a turn, or has a message that waits for a turn.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct BusyAgentBranch {
    /// The branch, as its read gives it.
    pub branch: AgentBranchView,
    /// The session that runs the turn, has the oldest waiting message, or started the sandbox,
    /// in that order.
    pub session: BusyAgentSession,
}

/// The thread that has the branch that another thread asked for.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ThreadBranchTaken {
    /// The short ID of that thread.
    pub short_id: String,
    /// The title of that thread.
    pub title: String,
}

/// Recovery context for a current, historical or reserved slug conflict.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SlugConflict {
    /// Input field carrying the rejected value.
    pub field: SlugField,
    /// First safe candidate observed while handling the rejection.
    pub suggested_slug: String,
}

/// Input field that a slug refusal names.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum SlugField {
    /// The `slug` input of a workspace or project write.
    Slug,
}

/// Pull request condition that prevents a cloud build or a view sandbox.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum IneligibleCause {
    /// The pull request is closed.
    ClosedPullRequest,
    /// The source repository differs from the bound repository or is absent.
    ForkPullRequest,
}

/// Safe eligibility refusal context of a cloud build or a view sandbox.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct BuildIneligible {
    /// Condition the caller can address through CI or another reference.
    pub cause: IneligibleCause,
}

/// Build already processing the requested head.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ActiveBuild {
    /// Build the caller can open.
    #[schema(value_type = Uuid)]
    pub build_id: BuildId,
}

/// Ready publication for the requested head and configuration.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PublishedBuild {
    /// Publication the caller can open.
    #[schema(value_type = Uuid)]
    pub publication_id: PublicationId,
}
