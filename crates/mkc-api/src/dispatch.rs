//! Authentication and command dispatch, with async handoffs for admitted requests.

use std::sync::Arc;

use mkc_auth::service::{Authenticator, Identity};
use mkc_domain::client_origins::ClientOrigin;
use mkc_publications::access::CatalogueAccess;
use mkc_publications::error;
use thiserror::Error;

use crate::action::Action;
use crate::agent_logins::service::AgentLoginsApi;
use crate::agent_sessions::file_diff::service::AgentFileDiffs;
use crate::agent_sessions::pull_request::service::AgentPullRequests;
use crate::agent_sessions::service::AgentSessionsApi;
use crate::billing::service::BillingService;
use crate::builds::service::BuildsApi;
use crate::configuration::DispatchTarget;
use crate::connect::service::ConnectApi;
use crate::dispatch_outcome::DispatchOutcome;
pub(crate) use crate::dispatch_request::{Request, WebhookHeaders};
use crate::endpoints::{self, Endpoint};
use crate::error::{ApiError, Result};
use crate::github::service::GitHubIntegration;
use crate::health::HealthCheck;
use crate::operation::Operation;
use crate::pagination::Pagination;
use crate::payload::{Payload, Reply};
use crate::platform::service::Platform;
use crate::preview_dispatch::PreviewHashSlots;
use crate::publication_views::AccessGrantView;
use crate::viewer::input::Query;
use crate::viewer::service::Viewer;
use crate::views::account::{MagicLinkView, SessionIssuedView};

/// The health and configuration endpoints are answered before authentication.
#[derive(Debug, Error)]
#[error("[mkc-api/dispatch] public read routed through authentication")]
struct PublicReadRouting;

#[unimock::unimock(api = [DispatchMock])]
pub(crate) trait Dispatcher: Send + Sync {
    fn dispatch(&self, request: Request) -> Result<DispatchOutcome>;
}

pub(crate) struct ApiDispatcher {
    pub(crate) health: Arc<dyn HealthCheck>,
    pub(crate) builds: Arc<dyn BuildsApi>,
    pub(crate) agent_logins: Option<Arc<dyn AgentLoginsApi>>,
    pub(crate) agent_sessions: Arc<dyn AgentSessionsApi>,
    /// Admit file diff reads and request them from the runner.
    pub(crate) file_diffs: Arc<dyn AgentFileDiffs>,
    /// Whether the branch sandbox settings loaded. Without them, both agent
    /// session starts and the message route answer `operation-unavailable`.
    pub(crate) branch_sandboxes: bool,
    /// Open pull request, composed only with the GitHub settings and the
    /// gateway, which gives the members' GitHub tokens.
    pub(crate) pull_requests: Option<Arc<dyn AgentPullRequests>>,
    pub(crate) viewer: Arc<dyn Viewer>,
    pub(crate) auth: Arc<dyn Authenticator>,
    pub(crate) platform: Arc<dyn Platform>,
    pub(crate) github: Option<Arc<dyn GitHubIntegration>>,
    pub(crate) billing: Option<Arc<dyn BillingService>>,
    pub(crate) access: Arc<dyn CatalogueAccess>,
    pub(crate) preview_hash_slots: PreviewHashSlots,
    /// Exchanges a sandbox's code for a link without session authentication.
    pub(crate) connect: Arc<dyn ConnectApi>,
}

impl Dispatcher for ApiDispatcher {
    fn dispatch(&self, request: Request) -> Result<DispatchOutcome> {
        if !request.operation.implemented() {
            return Err(ApiError::OperationUnavailable);
        }
        if request.operation == Operation::ExchangeConnectCode {
            let reply = self.exchange_connect_code(&request)?;
            return Ok(DispatchOutcome::Reply(reply));
        }
        if request.operation.desktop_grant() {
            return self
                .dispatch_desktop_grant(request)
                .map(DispatchOutcome::Reply);
        }
        if request.operation == Operation::OpenAgentBranchPullRequest {
            return self
                .admit_pull_request(request)
                .map(DispatchOutcome::PullRequest);
        }
        if request.operation == Operation::GetAgentTurnFileDiff {
            return self.admit_file_diff(request).map(DispatchOutcome::FileDiff);
        }
        match self.dispatch_target(request.operation.optional_configuration())? {
            DispatchTarget::GitHub(github) => {
                return self
                    .dispatch_github(request, github)
                    .map(DispatchOutcome::Reply);
            }
            DispatchTarget::Billing(billing) => {
                return self
                    .dispatch_billing(request, billing)
                    .map(DispatchOutcome::Reply);
            }
            DispatchTarget::AgentLogins(service) => {
                return self
                    .dispatch_agent_logins(request, service)
                    .map(DispatchOutcome::Reply);
            }
            DispatchTarget::Standard => {}
        }
        let preview_client = if request.operation == Operation::VerifyPreviewSignIn {
            Some(self.auth.origin(request.origin.as_deref())?)
        } else {
            None
        };
        let endpoint = endpoints::action(
            request.operation,
            &request.params,
            &request.body,
            &request.query,
        )?;
        let reply = match endpoint {
            Endpoint::AgentSessions => self.dispatch_agent_sessions(request),
            Endpoint::VerifyPreviewSignIn(input) => {
                let client = preview_client.ok_or(ApiError::CsrfRejected)?;
                return self
                    .admit_preview(request, client, input)
                    .map(DispatchOutcome::Preview);
            }
            Endpoint::GetHealth => Ok(Reply::ok(Payload::Health(self.health.check()?))),
            Endpoint::GetConfiguration => {
                Ok(Reply::ok(Payload::Configuration(self.configuration())))
            }
            Endpoint::SendMagicLink(input) => {
                let client = self.auth.origin(request.origin.as_deref())?;
                let result = self.auth.issue(
                    &input.email,
                    input.return_to.as_deref(),
                    &request.peer,
                    client,
                )?;
                Ok(Reply {
                    status: 202,
                    payload: Payload::MagicLink(MagicLinkView {
                        request_id: result.request_id,
                        resend_after: result.resend_after,
                    }),
                    cookie: None,
                    effects: Vec::new(),
                })
            }
            Endpoint::VerifyMagicLink(input) => {
                let client = self.auth.origin(request.origin.as_deref())?;
                let result = self
                    .auth
                    .verify(&input.token, request.credential.as_deref())?;
                let session = self.platform.session(&result.session.identity)?;
                Ok(Reply {
                    status: 200,
                    payload: Payload::SessionIssued(SessionIssuedView {
                        session,
                        return_to: result.return_to,
                    }),
                    cookie: Some(cookie(&result.session.credential, 2_592_000, client)),
                    effects: Vec::new(),
                })
            }
            endpoint => self.authenticated(request, endpoint),
        }?;
        Ok(DispatchOutcome::Reply(reply))
    }
}

impl ApiDispatcher {
    fn authenticated(&self, request: Request, endpoint: Endpoint) -> Result<Reply> {
        let identity = match request.credential.as_deref() {
            Some(credential) => Some(self.auth.authenticate(credential)?),
            None if request.operation.anonymous_read() => None,
            None => return Err(ApiError::Unauthenticated),
        };
        let client = if request.mutating {
            self.auth.csrf(
                identity.as_ref().ok_or(ApiError::Unauthenticated)?,
                request.origin.as_deref(),
                request.csrf.as_deref(),
            )?
        } else {
            ClientOrigin::App
        };
        match endpoint {
            Endpoint::GetHealth | Endpoint::GetConfiguration => {
                Err(ApiError::internal(PublicReadRouting))
            }
            Endpoint::CatalogueGrant(project, publication) => {
                let actor = identity.as_ref().ok_or(ApiError::Unauthenticated)?.user.id;
                let grant = match self.access.grant(actor, project, publication) {
                    Ok(grant) => grant,
                    Err(error::Error::Unauthorized) => return Err(ApiError::Unauthenticated),
                    Err(error::Error::Forbidden) => return Err(ApiError::PermissionDenied),
                    Err(error::Error::NotFound) => return Err(ApiError::NotFound),
                    Err(error) => return Err(ApiError::internal(error)),
                };
                Ok(Reply::created(Payload::CatalogueGrant(AccessGrantView {
                    grant: grant.grant,
                    exchange_url: grant.exchange_url,
                })))
            }
            Endpoint::GetSession => Ok(Reply::ok(Payload::Session(
                self.platform
                    .session(identity.as_ref().ok_or(ApiError::Unauthenticated)?)?,
            ))),
            Endpoint::SignOut => {
                self.auth.sign_out(
                    request
                        .credential
                        .as_deref()
                        .ok_or(ApiError::Unauthenticated)?,
                )?;
                Ok(Reply {
                    cookie: Some(cookie("", 0, client)),
                    ..Reply::empty()
                })
            }
            Endpoint::RotateSession => {
                let result = self.auth.rotate(
                    request
                        .credential
                        .as_deref()
                        .ok_or(ApiError::Unauthenticated)?,
                )?;
                let max_age = (result.identity.session.expires_at
                    - result.identity.session.last_seen_at)
                    .num_seconds()
                    .max(0);
                Ok(Reply {
                    status: 200,
                    payload: Payload::Session(self.platform.session(&result.identity)?),
                    cookie: Some(cookie(&result.credential, max_age, client)),
                    effects: Vec::new(),
                })
            }
            Endpoint::Builds(action) => self.builds.execute(
                identity.map(|Identity { user, .. }| user.id),
                action,
                &request.query,
            ),
            Endpoint::Viewer(action) => Ok(self.viewer.execute(
                identity.map(|Identity { user, .. }| user.id),
                action,
                Query::parse(action, &request.query)?,
            )?),
            Endpoint::Platform(action) => {
                let page = if matches!(
                    action,
                    Action::SuggestWorkspaceSlug(_) | Action::SuggestProjectSlug(..)
                ) {
                    Pagination::parse("")?
                } else {
                    Pagination::parse(&request.query)?
                };
                Ok(self.platform.execute(
                    identity.map(|Identity { user, .. }| user.id),
                    action,
                    page,
                )?)
            }
            Endpoint::SendMagicLink(_)
            | Endpoint::VerifyMagicLink(_)
            | Endpoint::VerifyPreviewSignIn(_)
            | Endpoint::DesktopGrant
            | Endpoint::AgentSessions
            | Endpoint::GitHub
            | Endpoint::Billing => Err(ApiError::OperationUnavailable),
        }
    }
}

pub(crate) fn cookie(credential: &str, max_age: i64, client: ClientOrigin) -> String {
    let same_site = match client {
        ClientOrigin::App => "Lax",
        ClientOrigin::Desktop => "None",
    };
    format!(
        "mkc_session={credential}; Path=/; Secure; HttpOnly; SameSite={same_site}; Max-Age={max_age}"
    )
}

#[cfg(test)]
#[path = "_tests_/dispatch_tests.rs"]
mod tests;
