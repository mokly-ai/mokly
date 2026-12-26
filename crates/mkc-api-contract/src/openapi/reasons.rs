//! Shared reason spellings; operation attributes own the ordered reason lists.

pub(super) const AGENT_LOGIN_REQUIRED: &str = "agent-login-required";
/// The operator paused messages to agents.
pub(super) const AGENT_MESSAGES_PAUSED: &str = "agent-messages-paused";
pub(super) const AGENT_MINUTES_SPENT: &str = "agent-minutes-spent";
/// The runner could not answer a file diff request.
pub(super) const AGENT_RUNNER_UNAVAILABLE: &str = "agent-runner-unavailable";
pub(super) const AGENT_SANDBOX_LIMIT: &str = "agent-sandbox-limit";
/// The branch whose diff was requested has no current sandbox.
pub(super) const AGENT_SANDBOX_LOST: &str = "agent-sandbox-lost";
/// The branch whose diff was requested has a paused sandbox.
pub(super) const AGENT_SANDBOX_PAUSED: &str = "agent-sandbox-paused";
pub(super) const ALREADY_MEMBER: &str = "already-member";
pub(super) const BUILD_ALREADY_ACTIVE: &str = "build-already-active";
pub(super) const BUILD_ALREADY_PUBLISHED: &str = "build-already-published";
pub(super) const BUILD_INELIGIBLE: &str = "build-ineligible";
pub(super) const BUILDS_UNAVAILABLE: &str = "builds-unavailable";
pub(super) const CONNECT_CODE_INVALID: &str = "connect-code-invalid";
pub(super) const CONNECT_TOKEN_INVALID: &str = "connect-token-invalid";
pub(super) const CONNECT_UNSUPPORTED_VERSION: &str = "connect-unsupported-version";
pub(super) const CSRF_REJECTED: &str = "csrf-rejected";
pub(super) const DUPLICATE_PROJECT: &str = "duplicate-project";
pub(super) const GITHUB_AUTH_INVALID: &str = "github-auth-invalid";
pub(super) const GITHUB_EMAIL_UNVERIFIED: &str = "github-email-unverified";
pub(super) const GITHUB_IDENTITY_CONFLICT: &str = "github-identity-conflict";
pub(super) const GITHUB_INSTALLATION_CONFLICT: &str = "github-installation-conflict";
pub(super) const GITHUB_SIGN_IN_REQUIRED: &str = "github-sign-in-required";
pub(super) const GOOGLE_AUTH_INVALID: &str = "google-auth-invalid";
pub(super) const GOOGLE_EMAIL_UNVERIFIED: &str = "google-email-unverified";
pub(super) const GOOGLE_IDENTITY_CONFLICT: &str = "google-identity-conflict";
pub(super) const INTERNAL_ERROR: &str = "internal-error";
pub(super) const INVALID_ANCHOR: &str = "invalid-anchor";
pub(super) const INVITATION_EXPIRED: &str = "invitation-expired";
pub(super) const LAST_OWNER: &str = "last-owner";
pub(super) const MAGIC_LINK_EXPIRED: &str = "magic-link-expired";
pub(super) const MAGIC_LINK_INVALID: &str = "magic-link-invalid";
pub(super) const MAGIC_LINK_USED: &str = "magic-link-used";
pub(super) const MIGRATIONS_PENDING: &str = "migrations-pending";
pub(super) const NOT_FOUND: &str = "not-found";
pub(super) const OPERATION_UNAVAILABLE: &str = "operation-unavailable";
pub(super) const PAYLOAD_TOO_LARGE: &str = "payload-too-large";
pub(super) const PERMISSION_DENIED: &str = "permission-denied";
pub(super) const PLAN_REQUIRED: &str = "plan-required";
pub(super) const PULL_REQUEST_NO_COMMITS: &str = "pull-request-no-commits";
pub(super) const RATE_LIMITED: &str = "rate-limited";
pub(super) const REVIEW_CLOSED: &str = "review-closed";
pub(super) const SCOPE_MISSING: &str = "scope-missing";
pub(super) const SESSION_EXPIRED: &str = "session-expired";
/// The sign-in would make a new account while new accounts are closed.
pub(super) const SIGN_UPS_CLOSED: &str = "sign-ups-closed";
pub(super) const SLUG_RESERVED: &str = "slug-reserved";
pub(super) const SLUG_TAKEN: &str = "slug-taken";
pub(super) const START_BRANCH_MISSING: &str = "start-branch-missing";
pub(super) const SUBSCRIPTION_ACTIVE: &str = "subscription-active";
pub(super) const UNAUTHENTICATED: &str = "unauthenticated";
pub(super) const UNAVAILABLE: &str = "unavailable";
pub(super) const UPLOAD_BLOB_MISMATCH: &str = "upload-blob-mismatch";
pub(super) const UPLOAD_EXPIRED: &str = "upload-expired";
pub(super) const UPLOAD_FAILED: &str = "upload-failed";
pub(super) const UPLOAD_FORBIDDEN: &str = "upload-forbidden";
pub(super) const UPLOAD_INCOMPLETE: &str = "upload-incomplete";
pub(super) const UPLOAD_INVALID_BUNDLE: &str = "upload-invalid-bundle";
pub(super) const UPLOAD_PLAN_REQUIRED: &str = "upload-plan-required";
pub(super) const UPLOAD_TIMEOUT: &str = "upload-timeout";
pub(super) const UPLOAD_TOO_LARGE: &str = "upload-too-large";
pub(super) const UPLOAD_UNAUTHORIZED: &str = "upload-unauthorized";
pub(super) const UPLOAD_UNAVAILABLE: &str = "upload-unavailable";
pub(super) const UPLOAD_UNKNOWN_BLOB: &str = "upload-unknown-blob";
pub(super) const UPLOAD_UNSUPPORTED_VERSION: &str = "upload-unsupported-version";
pub(super) const VALIDATION_FAILED: &str = "validation-failed";
pub(super) const VERSION_CONFLICT: &str = "version-conflict";
pub(super) const VIEW_SANDBOX_INELIGIBLE: &str = "view-sandbox-ineligible";
pub(super) const WEBHOOK_SIGNATURE_INVALID: &str = "webhook-signature-invalid";
