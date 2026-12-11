//! Scope requirements for every operation in the API contract.

use mkc_auth::scopes::{Scope, ScopeSet};

use crate::error::{ApiError, Result};
use crate::operation::Operation;

enum ScopeRequirement {
    Required(Scope),
    CredentialOnly,
    Anonymous,
}

impl Operation {
    fn scope_requirement(self) -> ScopeRequirement {
        match self {
            Self::GetHealth
            | Self::GetConfiguration
            | Self::GetOAuthDiscovery
            | Self::ExchangeOAuthToken
            | Self::RevokeOAuthToken
            | Self::SendMagicLink
            | Self::VerifyMagicLink
            | Self::VerifyPreviewSignIn
            | Self::StartGitHubSignIn
            | Self::VerifyGitHubSignIn
            | Self::ExchangeDesktopGrant
            | Self::ExchangeConnectCode
            | Self::ReceiveGitHubWebhook
            | Self::ReceiveBillingWebhook => ScopeRequirement::Anonymous,
            Self::GetSession
            | Self::RotateSession
            | Self::SignOut
            | Self::IssueDesktopGrant
            | Self::IssueOAuthAuthorization
            | Self::OpenConnectLink => ScopeRequirement::CredentialOnly,
            Self::UpdateAccount => ScopeRequirement::Required(Scope::AccountWrite),
            Self::ListWorkspaces
            | Self::SuggestWorkspaceSlug
            | Self::GetWorkspaceBySlug
            | Self::GetWorkspace => ScopeRequirement::Required(Scope::WorkspacesRead),
            Self::CreateWorkspace | Self::UpdateWorkspace | Self::DeleteWorkspace => {
                ScopeRequirement::Required(Scope::WorkspacesWrite)
            }
            Self::ListMembers | Self::ListProjectGrants => {
                ScopeRequirement::Required(Scope::MembersRead)
            }
            Self::InviteMember
            | Self::UpdateMember
            | Self::RemoveMember
            | Self::AcceptInvitation
            | Self::CreateProjectGrant
            | Self::UpdateProjectGrant
            | Self::RemoveProjectGrant => ScopeRequirement::Required(Scope::MembersWrite),
            Self::ListProjects
            | Self::SuggestProjectSlug
            | Self::GetProjectBySlug
            | Self::GetProject
            | Self::OpenLiveChannel => ScopeRequirement::Required(Scope::ProjectsRead),
            Self::CreateProject | Self::UpdateProject | Self::DeleteProject => {
                ScopeRequirement::Required(Scope::ProjectsWrite)
            }
            Self::ListHistory
            | Self::ListBranches
            | Self::ListPullRequests
            | Self::ListPublications
            | Self::GetPublication
            | Self::ListScreens
            | Self::GetShareLink
            | Self::IssueCatalogueGrant => ScopeRequirement::Required(Scope::PublicationsRead),
            Self::ListPublishTargets
            | Self::UploadPublication
            | Self::UploadPublicationBlob
            | Self::CompletePublicationUpload => ScopeRequirement::Required(Scope::Publish),
            Self::GetBuild | Self::ListBuildLog => ScopeRequirement::Required(Scope::BuildsRead),
            Self::RequestBuild | Self::CancelBuild => {
                ScopeRequirement::Required(Scope::BuildsWrite)
            }
            Self::ListThreads | Self::GetThread | Self::GetReview | Self::ListReviewAudit => {
                ScopeRequirement::Required(Scope::ReviewsRead)
            }
            Self::CreateThread
            | Self::ResolveThread
            | Self::ReplyToThread
            | Self::EditComment
            | Self::DeleteComment
            | Self::ApprovePublication
            | Self::WithdrawApproval => ScopeRequirement::Required(Scope::ReviewsWrite),
            Self::ListInstallations | Self::ListRepositories | Self::ListConfigPaths => {
                ScopeRequirement::Required(Scope::GitHubRead)
            }
            Self::ConnectGitHub
            | Self::DisconnectGitHub
            | Self::InstallGitHubApp
            | Self::CompleteGitHubInstallation
            | Self::DisconnectGitHubInstallation => ScopeRequirement::Required(Scope::GitHubWrite),
            Self::GetBilling => ScopeRequirement::Required(Scope::BillingRead),
            Self::StartCheckout | Self::OpenBillingPortal => {
                ScopeRequirement::Required(Scope::BillingWrite)
            }
            Self::ListPersonalApiKeys | Self::ListProjectApiKeys | Self::ListOAuthLogins => {
                ScopeRequirement::Required(Scope::KeysRead)
            }
            Self::CreatePersonalApiKey
            | Self::RevokeOAuthLogin
            | Self::RevokePersonalApiKey
            | Self::CreateProjectApiKey
            | Self::RevokeProjectApiKey => ScopeRequirement::Required(Scope::KeysWrite),
        }
    }

    /// Whether this GitHub setup operation binds its flow to a browser session.
    pub(crate) fn requires_github_session(self) -> bool {
        matches!(
            self,
            Self::ConnectGitHub | Self::InstallGitHubApp | Self::CompleteGitHubInstallation
        )
    }

    /// Whether this operation can succeed with an API key.
    pub(crate) fn accepts_api_key(self) -> bool {
        self.checks_bearer_scope()
            && !matches!(
                self.scope_requirement(),
                ScopeRequirement::Required(Scope::KeysWrite)
            )
            && self != Self::OpenLiveChannel
            && !self.requires_github_session()
    }

    /// Whether this operation can succeed with an OAuth access token.
    pub(crate) fn accepts_oauth_access(self) -> bool {
        self.checks_bearer_scope()
            && self != Self::OpenLiveChannel
            && !self.requires_github_session()
    }

    /// Whether a supplied bearer reaches scope resolution.
    pub(crate) fn checks_bearer_scope(self) -> bool {
        matches!(self.scope_requirement(), ScopeRequirement::Required(_))
            || self == Self::GetSession
    }

    /// Apply the scope check to a request with a verified credential.
    pub(crate) fn require_scope(self, scopes: ScopeSet) -> Result<()> {
        if let ScopeRequirement::Required(scope) = self.scope_requirement()
            && !scopes.contains(scope)
        {
            return Err(ApiError::ScopeMissing);
        }
        Ok(())
    }
}
