//! Scope requirements for every operation in the API contract.

use mkc_domain::scopes::{Scope, ScopeSet};

use crate::error::{ApiError, Result};
use crate::operation::Operation;

enum ScopeRequirement {
    Required(Scope),
    WorkspaceWrite(Scope),
    CredentialOnly,
    Anonymous,
}

impl ScopeRequirement {
    fn scope(self) -> Option<Scope> {
        match self {
            Self::Required(scope) | Self::WorkspaceWrite(scope) => Some(scope),
            Self::CredentialOnly | Self::Anonymous => None,
        }
    }
}

impl Operation {
    fn scope_requirement(self) -> ScopeRequirement {
        match self {
            Self::GetHealth
            | Self::GetConfiguration
            | Self::GetOAuthDiscovery
            | Self::GetMcpResourceMetadata
            | Self::RegisterOAuthClient
            | Self::ExchangeOAuthToken
            | Self::RevokeOAuthToken
            | Self::SendMagicLink
            | Self::VerifyMagicLink
            | Self::VerifyPreviewSignIn
            | Self::StartGitHubSignIn
            | Self::VerifyGitHubSignIn
            | Self::ExchangeConnectCode
            | Self::ReceiveGitHubWebhook
            | Self::ReceiveBillingWebhook => ScopeRequirement::Anonymous,
            Self::RotateSession
            | Self::SignOut
            | Self::GetOAuthClient
            | Self::IssueOAuthAuthorization
            | Self::OpenConnectLink => ScopeRequirement::CredentialOnly,
            Self::GetSession => ScopeRequirement::Required(Scope::AccountRead),
            Self::UpdateAccount | Self::SendFeedback => {
                ScopeRequirement::Required(Scope::AccountWrite)
            }
            Self::ListWorkspaces
            | Self::SuggestWorkspaceSlug
            | Self::GetWorkspaceBySlug
            | Self::GetWorkspace => ScopeRequirement::Required(Scope::WorkspacesRead),
            Self::CreateWorkspace | Self::UpdateWorkspace | Self::DeleteWorkspace => {
                ScopeRequirement::WorkspaceWrite(Scope::WorkspacesWrite)
            }
            Self::ListMembers | Self::ListProjectGrants => {
                ScopeRequirement::Required(Scope::MembersRead)
            }
            Self::InviteMember
            | Self::UpdateMember
            | Self::RemoveMember
            | Self::AcceptInvitation => ScopeRequirement::WorkspaceWrite(Scope::MembersWrite),
            Self::CreateProjectGrant | Self::UpdateProjectGrant | Self::RemoveProjectGrant => {
                ScopeRequirement::Required(Scope::MembersWrite)
            }
            Self::ListAccountProjects
            | Self::ListProjects
            | Self::SuggestProjectSlug
            | Self::GetProjectBySlug
            | Self::GetProject
            | Self::OpenLiveChannel => ScopeRequirement::Required(Scope::ProjectsRead),
            Self::CreateProject => ScopeRequirement::WorkspaceWrite(Scope::ProjectsWrite),
            Self::UpdateProject | Self::DeleteProject => {
                ScopeRequirement::Required(Scope::ProjectsWrite)
            }
            Self::ListHistory
            | Self::ListBranches
            | Self::ListPullRequests
            | Self::ListPublications
            | Self::GetPublication
            | Self::ListScreens
            | Self::GetShareLink
            | Self::IssueCatalogueGrant
            | Self::StartViewSandbox
            | Self::GetViewSandbox
            | Self::ReportViewSandboxReader
            | Self::IssueViewSandboxScreenGrant => {
                ScopeRequirement::Required(Scope::PublicationsRead)
            }
            Self::ListPublishTargets
            | Self::UploadPublication
            | Self::UploadPublicationBlob
            | Self::CompletePublicationUpload => ScopeRequirement::Required(Scope::Publish),
            Self::GetBuild | Self::ListBuildLog => ScopeRequirement::Required(Scope::BuildsRead),
            Self::RequestBuild | Self::CancelBuild => {
                ScopeRequirement::Required(Scope::BuildsWrite)
            }
            Self::ListCommentThreads
            | Self::GetCommentThread
            | Self::GetReview
            | Self::ListReviewAudit => ScopeRequirement::Required(Scope::ReviewsRead),
            Self::CreateCommentThread
            | Self::ResolveCommentThread
            | Self::ReplyToCommentThread
            | Self::EditComment
            | Self::DeleteComment
            | Self::ApprovePublication
            | Self::WithdrawApproval => ScopeRequirement::Required(Scope::ReviewsWrite),
            Self::ListInstallations | Self::ListRepositories | Self::ListConfigPaths => {
                ScopeRequirement::Required(Scope::GitHubRead)
            }
            Self::ConnectGitHub | Self::DisconnectGitHub => {
                ScopeRequirement::Required(Scope::GitHubWrite)
            }
            Self::InstallGitHubApp
            | Self::CompleteGitHubInstallation
            | Self::DisconnectGitHubInstallation => {
                ScopeRequirement::WorkspaceWrite(Scope::GitHubWrite)
            }
            Self::GetBilling => ScopeRequirement::Required(Scope::BillingRead),
            Self::StartCheckout | Self::OpenBillingPortal | Self::SetAgentOverageLimit => {
                ScopeRequirement::WorkspaceWrite(Scope::BillingWrite)
            }
            Self::ListPersonalApiKeys | Self::ListProjectApiKeys | Self::ListOAuthLogins => {
                ScopeRequirement::Required(Scope::KeysRead)
            }
            Self::CreatePersonalApiKey
            | Self::RevokeOAuthLogin
            | Self::RevokePersonalApiKey
            | Self::CreateProjectApiKey
            | Self::RevokeProjectApiKey => ScopeRequirement::Required(Scope::KeysWrite),
            Self::ListAgentBranches
            | Self::GetAgentBranch
            | Self::ListAgentSessions
            | Self::GetAgentSession
            | Self::GetAgentSessionAttachment
            | Self::ListAgentSessionEvents
            | Self::GetAgentTurnFileDiff
            | Self::ListStartBranches
            | Self::ListAccountAgentLogins
            | Self::ListWorkspaceAgentLogins => ScopeRequirement::Required(Scope::AgentsRead),
            Self::UploadAgentAttachment
            | Self::CreateAgentBranch
            | Self::OpenAgentBranchPullRequest
            | Self::ReportAgentBranchReader
            | Self::IssueScreenGrant
            | Self::CreateAgentBranchSession
            | Self::ShowAgentSessionTab
            | Self::HideAgentSessionTab
            | Self::SendAgentSessionMessage
            | Self::StopAgentSessionTurn
            | Self::SetAccountAgentLogin
            | Self::RemoveAccountAgentLogin => ScopeRequirement::Required(Scope::AgentsWrite),
            Self::ListThreads | Self::GetThread => ScopeRequirement::Required(Scope::ThreadsRead),
            Self::CreateThread | Self::OpenThread | Self::UpdateThread => {
                ScopeRequirement::Required(Scope::ThreadsWrite)
            }
            Self::SetWorkspaceAgentLogin | Self::RemoveWorkspaceAgentLogin => {
                ScopeRequirement::WorkspaceWrite(Scope::AgentsWrite)
            }
        }
    }

    /// Whether the operation can change a workspace beyond a single project.
    pub fn writes_workspace(self) -> bool {
        matches!(
            self.scope_requirement(),
            ScopeRequirement::WorkspaceWrite(_)
        )
    }

    /// Whether this GitHub setup operation binds its flow to a browser session.
    pub fn requires_github_session(self) -> bool {
        matches!(
            self,
            Self::ConnectGitHub | Self::InstallGitHubApp | Self::CompleteGitHubInstallation
        )
    }

    /// Whether this operation can succeed with an API key.
    pub fn accepts_api_key(self) -> bool {
        self.checks_bearer_scope()
            && !matches!(
                self.scope_requirement(),
                ScopeRequirement::Required(Scope::KeysWrite)
            )
            && !self.requires_github_session()
    }

    /// Whether this operation can succeed with an OAuth access token.
    pub fn accepts_oauth_access(self) -> bool {
        self.checks_bearer_scope() && !self.requires_github_session()
    }

    /// Whether a supplied bearer reaches scope resolution.
    pub fn checks_bearer_scope(self) -> bool {
        self.scope_requirement().scope().is_some()
    }

    /// Apply the scope check to a request with a verified credential.
    pub fn require_scope(self, scopes: ScopeSet) -> Result<()> {
        if let Some(scope) = self.scope_requirement().scope()
            && !scopes.contains(scope)
        {
            return Err(ApiError::ScopeMissing);
        }
        Ok(())
    }
}
