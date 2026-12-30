//! One error of every catalogued reason, with the data type each variant carries.

use std::borrow::Cow;

use chrono::DateTime;
use mkc_domain::values::{self, Plan};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::agent_session_error::AgentSessionError;
use crate::build_error::BuildError;
use crate::connect_error::ConnectError;
use crate::error::ApiError;
use crate::error_data::{
    ActiveBuild, AgentLoginRequired, AgentMinutesSpent, AgentSandboxLimit, BuildIneligible,
    DuplicateProject, IneligibleCause, PlanRequired, PublishedBuild, SlugConflict, SlugField,
    ThreadBranchTaken, VersionConflict,
};
use crate::sign_in_error::SignInError;
use crate::thread_error::ThreadError;
use crate::upload_error::UploadError;

/// An error, and the component name of the data type its variant carries.
#[expect(missing_docs, reason = "the struct doc names both fields")]
pub struct Sample {
    pub error: ApiError,
    pub data: Option<Cow<'static, str>>,
}

fn plain(error: ApiError) -> Sample {
    Sample { error, data: None }
}

/// The variant's signature proves that it carries `T`.
fn carrying<T: ToSchema>(variant: fn(T) -> ApiError, data: T) -> Sample {
    Sample {
        error: variant(data),
        data: Some(T::name()),
    }
}

fn slug_conflict() -> SlugConflict {
    SlugConflict {
        field: SlugField::Slug,
        suggested_slug: "available".into(),
    }
}

/// Every reason once; the tests compare these reasons with the catalogue.
pub fn samples() -> Vec<Sample> {
    vec![
        plain(ApiError::ValidationFailed),
        plain(ApiError::Build(BuildError::Unavailable)),
        carrying(
            |data| ApiError::Build(BuildError::Ineligible(data)),
            BuildIneligible {
                cause: IneligibleCause::ForkPullRequest,
            },
        ),
        carrying(
            |data| ApiError::Build(BuildError::AlreadyActive(data)),
            ActiveBuild {
                build_id: Uuid::from_u128(1).into(),
            },
        ),
        carrying(
            |data| ApiError::Build(BuildError::AlreadyPublished(data)),
            PublishedBuild {
                publication_id: Uuid::from_u128(1).into(),
            },
        ),
        plain(ApiError::GITHUB_AUTH_INVALID),
        plain(ApiError::GITHUB_EMAIL_UNVERIFIED),
        plain(ApiError::GITHUB_IDENTITY_CONFLICT),
        plain(ApiError::GITHUB_INSTALLATION_CONFLICT),
        plain(ApiError::WEBHOOK_SIGNATURE_INVALID),
        plain(ApiError::Unauthenticated),
        plain(ApiError::PermissionDenied),
        plain(ApiError::NotFound),
        carrying(
            ApiError::VersionConflict,
            VersionConflict { current_version: 2 },
        ),
        plain(ApiError::HeadChanged),
        plain(ApiError::RateLimited(60)),
        plain(ApiError::Unavailable),
        carrying(
            ApiError::DuplicateProject,
            DuplicateProject {
                existing_project_id: Uuid::from_u128(1).into(),
            },
        ),
        carrying(ApiError::SlugTaken, slug_conflict()),
        carrying(ApiError::SlugReserved, slug_conflict()),
        plain(ApiError::LastOwner),
        carrying(
            ApiError::PlanRequired,
            PlanRequired {
                required_plan: Plan::Team,
                feature: "private-projects".into(),
            },
        ),
        plain(ApiError::SubscriptionActive),
        carrying(
            |data| ApiError::AgentSession(AgentSessionError::LoginRequired(data)),
            AgentLoginRequired {
                plan: Plan::Team,
                credits_spent: true,
                resets_at: Some(DateTime::UNIX_EPOCH),
            },
        ),
        carrying(
            |data| ApiError::AgentSession(AgentSessionError::MinutesSpent(data)),
            AgentMinutesSpent {
                plan: Plan::Free,
                resets_at: DateTime::UNIX_EPOCH,
                minutes: 300,
            },
        ),
        carrying(
            |data| ApiError::AgentSession(AgentSessionError::SandboxLimit(data)),
            AgentSandboxLimit {
                branches: Vec::new(),
            },
        ),
        plain(ApiError::AgentSession(
            AgentSessionError::GitHubSignInRequired,
        )),
        plain(ApiError::AgentSession(
            AgentSessionError::PullRequestNoCommits,
        )),
        plain(ApiError::AgentSession(
            AgentSessionError::StartBranchMissing,
        )),
        plain(ApiError::AgentSession(AgentSessionError::MessagesPaused)),
        plain(ApiError::AgentSession(AgentSessionError::SandboxPaused)),
        plain(ApiError::AgentSession(AgentSessionError::SandboxLost)),
        plain(ApiError::AgentSession(AgentSessionError::RunnerUnavailable)),
        carrying(
            |data| ApiError::AgentSession(AgentSessionError::ViewSandboxIneligible(data)),
            BuildIneligible {
                cause: IneligibleCause::ClosedPullRequest,
            },
        ),
        plain(ApiError::Thread(ThreadError::BranchRefused)),
        carrying(
            |data| ApiError::Thread(ThreadError::BranchTaken(data)),
            ThreadBranchTaken {
                short_id: "k3x9q2ab".into(),
                title: "Pricing table on mobile".into(),
            },
        ),
        plain(ApiError::CsrfRejected),
        plain(ApiError::ScopeMissing),
        plain(ApiError::SignIn(SignInError::MagicLinkInvalid)),
        plain(ApiError::SignIn(SignInError::MagicLinkExpired)),
        plain(ApiError::SignIn(SignInError::MagicLinkUsed)),
        plain(ApiError::SignIn(SignInError::SignUpsClosed)),
        plain(ApiError::SessionExpired),
        plain(ApiError::TokenRevoked),
        plain(ApiError::InvitationExpired),
        plain(ApiError::AlreadyMember),
        plain(ApiError::OperationUnavailable),
        plain(ApiError::MigrationsPending),
        plain(ApiError::MethodNotAllowed),
        plain(ApiError::PayloadTooLarge),
        plain(ApiError::internal(values::Error::Role)),
        plain(ApiError::InvalidAnchor),
        plain(ApiError::ReviewClosed),
        plain(ApiError::Connect(ConnectError::CodeInvalid)),
        plain(ApiError::Connect(ConnectError::UnsupportedVersion)),
        plain(ApiError::Connect(ConnectError::TokenInvalid)),
        plain(ApiError::Upload(UploadError::UnsupportedVersion)),
        plain(ApiError::Upload(UploadError::InvalidBundle)),
        plain(ApiError::Upload(UploadError::Unauthorized)),
        plain(ApiError::Upload(UploadError::Forbidden)),
        plain(ApiError::Upload(UploadError::PlanRequired)),
        plain(ApiError::Upload(UploadError::TooLarge)),
        plain(ApiError::Upload(UploadError::Unavailable)),
        plain(ApiError::Upload(UploadError::Timeout)),
        plain(ApiError::Upload(UploadError::BlobMismatch)),
        plain(ApiError::Upload(UploadError::UnknownBlob)),
        plain(ApiError::Upload(UploadError::Incomplete)),
        plain(ApiError::Upload(UploadError::Expired)),
        plain(ApiError::Upload(UploadError::internal(values::Error::Role))),
    ]
}
