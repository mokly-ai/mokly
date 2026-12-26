//! Root OpenAPI document, assembled from the area contracts in stable order.

use utoipa::{Modify, OpenApi};

use super::metadata::{DeferredOperations, Metadata};
use super::responses::ErrorResponse;
use super::session_cookie::SessionCookie;
use super::tagged::ClosedTaggedVariants;
use super::{
    account, agent_attachments, agent_branch_list, agent_branch_readers, agent_file_diffs,
    agent_logins, agent_pull_requests, agent_session_tabs, agent_sessions, api_keys, approvals,
    billing, builds, catalogue_access, comments, configuration, connect, feedback, github, google,
    grants, health, live, members, oauth, projects, publications, publish_targets, screen_grants,
    start_branches, uploads, view_sandboxes, workspaces,
};

/// Root metadata for the complete Rust-owned HTTP contract.
#[derive(OpenApi)]
#[openapi(
    info(title = "Mokly Cloud product API", version = "0.1.0", description = "Platform API with explicit 503 responses for deferred approval operations. Browser credentials land at /auth/email/callback, /auth/desktop/callback, /auth/github/callback, /auth/github/install or /auth/google/callback. The /v1 callback operations below remain on the API origin. See the REST and authentication protocols. Screen selections use entry paths with the Mokly segment grammar."),
    servers((url = "/")),
    tags(
        (name = "Health", description = "Public process identity and database readiness."),
        (name = "Configuration", description = "Public configuration of optional operations."),
        (name = "Account", description = "Sessions, identity, installation selection and feedback."),
        (name = "Connect", description = "Code exchange for mokly connect."),
        (name = "Workspace", description = "Workspaces, projects, settings, billing and publications."),
        (name = "Review", description = "Screen threads and publication approvals."),
    ),
    security(("session" = [])),
    components(responses(ErrorResponse)),
    modifiers(&Metadata)
)]
struct Root;

/// Complete document shared by router construction, CLI output and contract tests.
pub struct ApiDoc;

impl OpenApi for ApiDoc {
    fn openapi() -> utoipa::openapi::OpenApi {
        let mut document = Root::openapi();
        for area in [
            health::Doc::openapi(),
            configuration::Doc::openapi(),
            account::Doc::openapi(),
            feedback::Doc::openapi(),
            agent_logins::Doc::openapi(),
            oauth::Doc::openapi(),
            connect::Doc::openapi(),
            github::Doc::openapi(),
            google::Doc::openapi(),
            workspaces::Doc::openapi(),
            members::Doc::openapi(),
            projects::Doc::openapi(),
            api_keys::Doc::openapi(),
            publish_targets::Doc::openapi(),
            grants::Doc::openapi(),
            builds::Doc::openapi(),
            agent_sessions::Doc::openapi(),
            agent_attachments::Doc::openapi(),
            agent_file_diffs::Doc::openapi(),
            agent_branch_list::Doc::openapi(),
            agent_pull_requests::Doc::openapi(),
            agent_branch_readers::Doc::openapi(),
            screen_grants::Doc::openapi(),
            agent_session_tabs::Doc::openapi(),
            start_branches::Doc::openapi(),
            view_sandboxes::Doc::openapi(),
            live::Doc::openapi(),
            publications::Doc::openapi(),
            uploads::Doc::openapi(),
            catalogue_access::Doc::openapi(),
            billing::Doc::openapi(),
            comments::Doc::openapi(),
            approvals::Doc::openapi(),
        ] {
            document.merge(area);
        }
        ClosedTaggedVariants.modify(&mut document);
        DeferredOperations.modify(&mut document);
        SessionCookie.modify(&mut document);
        document
    }
}
