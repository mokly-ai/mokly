//! Runtime capabilities for the typed operation inventory.

use crate::operation::Operation;

/// Declare the gate and its complete inventory from one list.
macro_rules! optional_configurations {
    ($($(#[$doc:meta])* $kind:ident),+ $(,)?) => {
        /// Runtime configuration required by groups of optional operations.
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        pub enum OptionalConfiguration {
            $($(#[$doc])* $kind),+
        }

        impl OptionalConfiguration {
            /// Every configuration that the public answer must cover.
            pub const ALL: &[Self] = &[$(Self::$kind),+];
        }
    };
}

optional_configurations!(
    /// Configured shared preview account.
    PreviewSignIn,
    /// Configured GitHub integration.
    GitHub,
    /// Configured Google sign-in integration.
    Google,
    /// Configured billing service.
    Billing,
    /// Configured key ring for agent logins.
    AgentLogins,
    /// Configured branch sandboxes, which agent session starts and messages and view
    /// sandboxes need.
    BranchSandboxes,
);

#[expect(missing_docs, reason = "each method name says what it selects")]
impl Operation {
    pub fn oauth(self) -> bool {
        self.oauth_form()
            || matches!(
                self,
                Self::GetOAuthDiscovery
                    | Self::IssueOAuthAuthorization
                    | Self::ListOAuthLogins
                    | Self::RevokeOAuthLogin
            )
    }

    pub fn oauth_form(self) -> bool {
        matches!(self, Self::ExchangeOAuthToken | Self::RevokeOAuthToken)
    }

    pub fn billing(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::Billing)
    }

    pub fn agent_logins(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::AgentLogins)
    }

    pub fn github(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::GitHub)
    }

    /// Whether the operation needs Google sign-in configuration.
    pub fn google(self) -> bool {
        self.optional_configuration() == Some(OptionalConfiguration::Google)
    }

    pub fn agent_sessions(self) -> bool {
        matches!(
            self,
            Self::UploadAgentAttachment
                | Self::CreateAgentBranch
                | Self::CreateAgentBranchSession
                | Self::GetAgentBranch
                | Self::ListAgentBranches
                | Self::IssueScreenGrant
                | Self::ListAgentSessions
                | Self::GetAgentSession
                | Self::GetAgentSessionAttachment
                | Self::GetAgentTurnFileDiff
                | Self::ListAgentSessionEvents
                | Self::SendAgentSessionMessage
                | Self::StopAgentSessionTurn
                | Self::OpenAgentBranchPullRequest
                | Self::ReportAgentBranchReader
                | Self::HideAgentSessionTab
                | Self::ShowAgentSessionTab
                | Self::ListStartBranches
                | Self::StartViewSandbox
                | Self::GetViewSandbox
                | Self::ReportViewSandboxReader
                | Self::IssueViewSandboxScreenGrant
        )
    }

    pub fn optional_configuration(self) -> Option<OptionalConfiguration> {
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
            Self::StartGoogleSignIn | Self::VerifyGoogleSignIn => {
                Some(OptionalConfiguration::Google)
            }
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
            | Self::SendAgentSessionMessage
            | Self::StartViewSandbox
            | Self::GetViewSandbox
            | Self::ReportViewSandboxReader
            | Self::IssueViewSandboxScreenGrant => Some(OptionalConfiguration::BranchSandboxes),
            _ => None,
        }
    }
    /// Bearer-authenticated publication upload requests, handled outside JSON dispatch.
    pub fn upload(self) -> bool {
        matches!(
            self,
            Self::UploadPublication | Self::UploadPublicationBlob | Self::CompletePublicationUpload
        )
    }

    /// A project WebSocket upgrade handled outside JSON dispatch.
    pub fn live(self) -> bool {
        self == Self::OpenLiveChannel
    }

    /// A bearer-authenticated connect upgrade handled outside JSON dispatch.
    pub fn connect_link(self) -> bool {
        self == Self::OpenConnectLink
    }

    pub fn anonymous_read(self) -> bool {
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
                | Self::GetViewSandbox
        )
    }

    /// A write that a reader with no credential may send for a public project: the view
    /// sandbox routes, which need project read access.
    pub fn anonymous_write(self) -> bool {
        matches!(
            self,
            Self::StartViewSandbox
                | Self::ReportViewSandboxReader
                | Self::IssueViewSandboxScreenGrant
        )
    }

    pub fn implemented(self) -> bool {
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
                    | Self::ListAccountProjects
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
                    | Self::ListThreads
                    | Self::CreateThread
                    | Self::GetThread
                    | Self::ResolveThread
                    | Self::ReplyToThread
                    | Self::EditComment
                    | Self::DeleteComment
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
                    | Self::SendFeedback
                    | Self::AcceptInvitation
            )
    }

    pub fn body_limit(self) -> usize {
        match self {
            Self::UploadAgentAttachment => 64_000_000,
            Self::SendFeedback => 10_000_000,
            Self::ReceiveGitHubWebhook | Self::ReceiveBillingWebhook => 2 * 1024 * 1024,
            _ => 16 * 1024,
        }
    }

    pub fn required_single_headers(self) -> &'static [&'static str] {
        match self {
            Self::ReceiveGitHubWebhook => {
                &["x-github-delivery", "x-github-event", "x-hub-signature-256"]
            }
            Self::ReceiveBillingWebhook => &["stripe-signature"],
            _ => &[],
        }
    }
}
