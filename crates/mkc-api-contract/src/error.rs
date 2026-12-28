//! The sole HTTP error contract; dependency errors are translated at this boundary.

use std::result;

use internal_error::InternalError;
use thiserror::Error;

use crate::agent_session_error::AgentSessionError;
use crate::build_error::BuildError;
use crate::connect_error::ConnectError;
use crate::error_data::{DuplicateProject, PlanRequired, SlugConflict, VersionConflict};
use crate::github_error::GitHubError;
use crate::sign_in_error::SignInError;
use crate::thread_error::ThreadError;
use crate::upload_error::UploadError;

/// Result at the HTTP dispatch boundary.
pub type Result<T> = result::Result<T, ApiError>;

/// Stable HTTP reasons with client-safe messages and optional typed data.
#[derive(Debug, Error, internal_error::ErrorContract, rpc_error::RpcError)]
pub enum ApiError {
    /// Agent session start and message refusals.
    #[error("[mkc-api-contract/error] agent session: {0}")]
    #[delegate]
    AgentSession(AgentSessionError),
    /// Refusals of the threads of a project.
    #[error("[mkc-api-contract/error] thread: {0}")]
    #[delegate]
    Thread(ThreadError),
    /// Cloud build and Automatic builds refusals.
    #[error("[mkc-api-contract/error] build: {0}")]
    #[delegate]
    Build(BuildError),
    /// Code exchange and link upgrade reasons.
    #[error("[mkc-api-contract/error] connect: {0}")]
    #[delegate]
    Connect(ConnectError),
    /// GitHub sign-in, installation and webhook reasons.
    #[error("[mkc-api-contract/error] github: {0}")]
    #[delegate]
    GitHub(GitHubError),
    /// Email sign-in link reasons.
    #[error("[mkc-api-contract/error] sign-in: {0}")]
    #[delegate]
    SignIn(SignInError),
    /// Publication upload reasons retain the producer's HTTP status contract.
    #[error("[mkc-api-contract/error] upload: {0}")]
    #[delegate]
    Upload(UploadError),
    /// Check the details and try again.
    #[error("[mkc-api-contract/error] validation-failed")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "validation-failed",
        message = "Check the details and try again."
    )]
    ValidationFailed,
    /// Sign in to continue.
    #[error("[mkc-api-contract/error] unauthenticated")]
    #[rpc_error(
        code = "unauthenticated",
        severity = "warn",
        reason = "unauthenticated",
        message = "Sign in to continue."
    )]
    Unauthenticated,
    /// Ask an administrator for access.
    #[error("[mkc-api-contract/error] permission-denied")]
    #[rpc_error(
        code = "permission-denied",
        severity = "warn",
        reason = "permission-denied",
        message = "Ask an administrator for access."
    )]
    PermissionDenied,
    /// This item is unavailable.
    #[error("[mkc-api-contract/error] not-found")]
    #[rpc_error(
        code = "not-found",
        severity = "warn",
        reason = "not-found",
        message = "This item is unavailable."
    )]
    NotFound,
    /// Refresh to see the latest changes.
    #[error("[mkc-api-contract/error] version-conflict")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "version-conflict",
        message = "Refresh to see the latest changes."
    )]
    VersionConflict(VersionConflict),
    /// Refresh to see the latest publication.
    #[error("[mkc-api-contract/error] head-changed")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "head-changed",
        message = "Refresh to see the latest publication."
    )]
    HeadChanged,
    /// Wait before requesting another link.
    #[error("[mkc-api-contract/error] rate-limited")]
    #[rpc_error(
        code = "resource-exhausted",
        severity = "warn",
        reason = "rate-limited",
        message = "Wait before requesting another link.",
        data = "omit"
    )]
    RateLimited(i64),
    /// Please try again shortly.
    #[error("[mkc-api-contract/error] unavailable")]
    #[rpc_error(
        code = "unavailable",
        reason = "unavailable",
        message = "Please try again shortly."
    )]
    Unavailable,
    /// Open the existing project.
    #[error("[mkc-api-contract/error] duplicate-project")]
    #[rpc_error(
        code = "already-exists",
        severity = "warn",
        reason = "duplicate-project",
        message = "Open the existing project."
    )]
    DuplicateProject(DuplicateProject),
    /// Upgrade to Team to use this feature.
    #[error("[mkc-api-contract/error] plan-required")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "plan-required",
        message = "Upgrade to Team to use this feature."
    )]
    PlanRequired(PlanRequired),
    /// Cancel the subscription in billing before continuing.
    #[error("[mkc-api-contract/error] subscription-active")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "subscription-active",
        message = "Cancel the subscription in billing before continuing."
    )]
    SubscriptionActive,
    /// Choose another address.
    #[error("[mkc-api-contract/error] slug-taken")]
    #[rpc_error(
        code = "already-exists",
        severity = "warn",
        reason = "slug-taken",
        message = "Choose another address."
    )]
    SlugTaken(SlugConflict),
    /// Choose another address.
    #[error("[mkc-api-contract/error] slug-reserved")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "slug-reserved",
        message = "Choose another address."
    )]
    SlugReserved(SlugConflict),
    /// Assign another owner before continuing.
    #[error("[mkc-api-contract/error] last-owner")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "last-owner",
        message = "Assign another owner before continuing."
    )]
    LastOwner,
    /// Refresh the page and try again.
    #[error("[mkc-api-contract/error] csrf-rejected")]
    #[rpc_error(
        code = "permission-denied",
        severity = "warn",
        reason = "csrf-rejected",
        message = "Refresh the page and try again."
    )]
    CsrfRejected,
    /// The credential lacks the scope required for this action.
    #[error("[mkc-api-contract/error] scope-missing")]
    #[rpc_error(
        code = "permission-denied",
        severity = "warn",
        reason = "scope-missing",
        message = "Use a key or sign-in that allows this action."
    )]
    ScopeMissing,
    /// Sign in to continue.
    #[error("[mkc-api-contract/error] session-expired")]
    #[rpc_error(
        code = "unauthenticated",
        severity = "warn",
        reason = "session-expired",
        message = "Sign in to continue."
    )]
    SessionExpired,
    /// Create a new publishing token.
    #[error("[mkc-api-contract/error] token-revoked")]
    #[rpc_error(
        code = "unauthenticated",
        severity = "warn",
        reason = "token-revoked",
        message = "Create a new publishing token."
    )]
    TokenRevoked,
    /// Ask for a new invitation.
    #[error("[mkc-api-contract/error] invitation-expired")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "invitation-expired",
        message = "Ask for a new invitation."
    )]
    InvitationExpired,
    /// This person already has access or an invitation.
    #[error("[mkc-api-contract/error] already-member")]
    #[rpc_error(
        code = "already-exists",
        severity = "warn",
        reason = "already-member",
        message = "This person already has access or an invitation."
    )]
    AlreadyMember,
    /// This action is not available yet.
    #[error("[mkc-api-contract/error] operation-unavailable")]
    #[rpc_error(
        code = "unavailable",
        reason = "operation-unavailable",
        message = "This action is not available yet."
    )]
    OperationUnavailable,
    /// Database migrations must finish before this process serves requests.
    #[error("[mkc-api-contract/error] migrations-pending")]
    #[rpc_error(
        code = "unavailable",
        reason = "migrations-pending",
        message = "Please try again shortly."
    )]
    MigrationsPending,
    /// This action is unavailable.
    #[error("[mkc-api-contract/error] method-not-allowed")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "method-not-allowed",
        message = "This action is unavailable."
    )]
    MethodNotAllowed,
    /// Send a smaller request.
    #[error("[mkc-api-contract/error] payload-too-large")]
    #[rpc_error(
        code = "payload-too-large",
        severity = "warn",
        reason = "payload-too-large",
        message = "Send a smaller request."
    )]
    PayloadTooLarge,
    /// Please try again shortly.
    #[error("[mkc-api-contract/error] internal: {0:?}")]
    #[rpc_error(
        code = "internal",
        reason = "internal-error",
        message = "Please try again shortly."
    )]
    Internal(#[from] InternalError),
    /// Choose a valid comment location.
    #[error("[mkc-api-contract/error] invalid-anchor")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "invalid-anchor",
        message = "Choose a valid comment location."
    )]
    InvalidAnchor,
    /// This pull request's comments are read-only.
    #[error("[mkc-api-contract/error] review-closed")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "review-closed",
        message = "This pull request's comments are read-only."
    )]
    ReviewClosed,
}
