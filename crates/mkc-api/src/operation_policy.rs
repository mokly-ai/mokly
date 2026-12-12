//! Runtime capabilities for the typed operation inventory.

use crate::operation::{Operation, OptionalConfiguration};

impl Operation {
    pub(crate) fn oauth(self) -> bool {
        self.oauth_form()
            || matches!(
                self,
                Self::GetOAuthDiscovery
                    | Self::IssueOAuthAuthorization
                    | Self::ListOAuthLogins
                    | Self::RevokeOAuthLogin
            )
    }

    pub(crate) fn oauth_form(self) -> bool {
        matches!(self, Self::ExchangeOAuthToken | Self::RevokeOAuthToken)
    }

    pub(crate) fn billing(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::Billing)
    }

    pub(crate) fn agent_logins(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::AgentLogins)
    }

    pub(crate) fn github(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::GitHub)
    }

    pub(crate) fn agent_sessions(self) -> bool {
        matches!(
            self,
            Self::CreateAgentBranch
                | Self::SuggestAgentBranchName
                | Self::CreateAgentBranchSession
                | Self::GetAgentBranch
                | Self::ListAgentBranches
                | Self::IssueScreenGrant
                | Self::ListAgentSessions
                | Self::GetAgentSession
                | Self::GetAgentTurnFileDiff
                | Self::ListAgentSessionEvents
                | Self::SendAgentSessionMessage
                | Self::StopAgentSessionTurn
                | Self::OpenAgentBranchPullRequest
                | Self::ReportAgentBranchReader
                | Self::HideAgentSessionTab
                | Self::ShowAgentSessionTab
                | Self::ListStartBranches
        )
    }

    pub(crate) fn optional_configuration(self) -> Option<OptionalConfiguration> {
        match self {
            Self::VerifyPreviewSignIn => Some(OptionalConfiguration::PreviewSignIn),
            Self::ConnectGitHub
            | Self::StartGitHubSignIn
            | Self::VerifyGitHubSignIn
            | Self::DisconnectGitHub
            | Self::CompleteGitHubInstallation
            | Self::DisconnectGitHubInstallation
            | Self::ReceiveGitHubWebhook
            | Self::ListInstallations
            | Self::InstallGitHubApp
            | Self::ListRepositories
            | Self::ListConfigPaths => Some(OptionalConfiguration::GitHub),
            Self::GetBilling
            | Self::SetAgentOverageLimit
            | Self::StartCheckout
            | Self::OpenBillingPortal
            | Self::ReceiveBillingWebhook => Some(OptionalConfiguration::Billing),
            Self::ListAccountAgentLogins
            | Self::SetAccountAgentLogin
            | Self::RemoveAccountAgentLogin
            | Self::ListWorkspaceAgentLogins
            | Self::SetWorkspaceAgentLogin
            | Self::RemoveWorkspaceAgentLogin => Some(OptionalConfiguration::AgentLogins),
            Self::CreateAgentBranch
            | Self::CreateAgentBranchSession
            | Self::SendAgentSessionMessage => Some(OptionalConfiguration::BranchSandboxes),
            _ => None,
        }
    }
    /// Bearer-authenticated publication upload requests, handled outside JSON dispatch.
    pub(crate) fn upload(self) -> bool {
        matches!(
            self,
            Self::UploadPublication | Self::UploadPublicationBlob | Self::CompletePublicationUpload
        )
    }

    /// A project WebSocket upgrade handled outside JSON dispatch.
    pub(crate) fn live(self) -> bool {
        self == Self::OpenLiveChannel
    }

    /// A bearer-authenticated connect upgrade handled outside JSON dispatch.
    pub(crate) fn connect_link(self) -> bool {
        self == Self::OpenConnectLink
    }

    pub(crate) fn anonymous_read(self) -> bool {
        matches!(
            self,
            Self::GetHealth
                | Self::GetConfiguration
                | Self::GetOAuthDiscovery
                | Self::GetProject
                | Self::GetProjectBySlug
                | Self::GetPublication
                | Self::ListScreens
                | Self::ListBranches
                | Self::ListPullRequests
                | Self::ListPublications
                | Self::ListHistory
                | Self::GetBuild
                | Self::ListBuildLog
                | Self::GetShareLink
        )
    }

    pub(crate) fn implemented(self) -> bool {
        self.agent_sessions()
            || self.optional_configuration().is_some()
            || self.oauth()
            || matches!(
                self,
                Self::GetHealth
                    | Self::GetConfiguration
                    | Self::OpenLiveChannel
                    | Self::ExchangeConnectCode
                    | Self::OpenConnectLink
                    | Self::UploadPublication
                    | Self::UploadPublicationBlob
                    | Self::CompletePublicationUpload
                    | Self::IssueCatalogueGrant
                    | Self::GetSession
                    | Self::SignOut
                    | Self::RotateSession
                    | Self::SendMagicLink
                    | Self::ListWorkspaces
                    | Self::CreateWorkspace
                    | Self::SuggestWorkspaceSlug
                    | Self::GetWorkspace
                    | Self::GetWorkspaceBySlug
                    | Self::UpdateWorkspace
                    | Self::DeleteWorkspace
                    | Self::ListMembers
                    | Self::InviteMember
                    | Self::UpdateMember
                    | Self::RemoveMember
                    | Self::ListProjects
                    | Self::CreateProject
                    | Self::SuggestProjectSlug
                    | Self::ListBranches
                    | Self::ListPullRequests
                    | Self::ListPublications
                    | Self::RequestBuild
                    | Self::CancelBuild
                    | Self::ListHistory
                    | Self::GetBuild
                    | Self::ListBuildLog
                    | Self::GetPublication
                    | Self::ListScreens
                    | Self::GetShareLink
                    | Self::GetProject
                    | Self::GetProjectBySlug
                    | Self::UpdateProject
                    | Self::DeleteProject
                    | Self::ListPersonalApiKeys
                    | Self::CreatePersonalApiKey
                    | Self::RevokePersonalApiKey
                    | Self::ListProjectApiKeys
                    | Self::CreateProjectApiKey
                    | Self::RevokeProjectApiKey
                    | Self::ListPublishTargets
                    | Self::ListProjectGrants
                    | Self::CreateProjectGrant
                    | Self::UpdateProjectGrant
                    | Self::RemoveProjectGrant
                    | Self::VerifyMagicLink
                    | Self::UpdateAccount
                    | Self::AcceptInvitation
            )
    }

    pub(crate) fn body_limit(self) -> usize {
        if matches!(
            self,
            Self::ReceiveGitHubWebhook | Self::ReceiveBillingWebhook
        ) {
            2 * 1024 * 1024
        } else {
            16 * 1024
        }
    }

    pub(crate) fn required_single_headers(self) -> &'static [&'static str] {
        match self {
            Self::ReceiveGitHubWebhook => {
                &["x-github-delivery", "x-github-event", "x-hub-signature-256"]
            }
            Self::ReceiveBillingWebhook => &["stripe-signature"],
            _ => &[],
        }
    }
}
