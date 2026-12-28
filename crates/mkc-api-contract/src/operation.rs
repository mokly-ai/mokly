//! Typed operation identifiers shared by the OpenAPI contract and dispatch.

use serde::Deserialize;
use serde::de::value::{Error, StrDeserializer};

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
    /// Configured billing service.
    Billing,
    /// Configured key ring for agent logins.
    AgentLogins,
    /// Configured branch sandboxes, which agent session starts and messages and view
    /// sandboxes need.
    BranchSandboxes,
);

#[expect(missing_docs, reason = "each variant is named by its operation ID")]
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
pub enum Operation {
    #[serde(rename = "getHealth")]
    GetHealth,
    /// Read the public API configuration.
    #[serde(rename = "getConfiguration")]
    GetConfiguration,
    #[serde(rename = "getOAuthDiscovery")]
    GetOAuthDiscovery,
    #[serde(rename = "issueOAuthAuthorization")]
    IssueOAuthAuthorization,
    #[serde(rename = "exchangeOAuthToken")]
    ExchangeOAuthToken,
    #[serde(rename = "revokeOAuthToken")]
    RevokeOAuthToken,
    #[serde(rename = "listOAuthLogins")]
    ListOAuthLogins,
    #[serde(rename = "revokeOAuthLogin")]
    RevokeOAuthLogin,
    #[serde(rename = "openLiveChannel")]
    OpenLiveChannel,
    #[serde(rename = "uploadPublication")]
    UploadPublication,
    #[serde(rename = "uploadPublicationBlob")]
    UploadPublicationBlob,
    #[serde(rename = "completePublicationUpload")]
    CompletePublicationUpload,
    /// Issue a one-use grant for an agent branch's session host.
    #[serde(rename = "issueScreenGrant")]
    IssueScreenGrant,
    #[serde(rename = "issueCatalogueGrant")]
    IssueCatalogueGrant,
    #[serde(rename = "getSession")]
    GetSession,
    /// List the caller's projects across workspaces.
    #[serde(rename = "listAccountProjects")]
    ListAccountProjects,
    #[serde(rename = "signOut")]
    SignOut,
    #[serde(rename = "rotateSession")]
    RotateSession,
    #[serde(rename = "sendMagicLink")]
    SendMagicLink,
    #[serde(rename = "verifyPreviewSignIn")]
    VerifyPreviewSignIn,
    /// Exchange a branch sandbox's code for a link grant.
    #[serde(rename = "exchangeConnectCode")]
    ExchangeConnectCode,
    /// Upgrade a sandbox link to its WebSocket.
    #[serde(rename = "openConnectLink")]
    OpenConnectLink,
    #[serde(rename = "connectGitHub")]
    ConnectGitHub,
    #[serde(rename = "startGitHubSignIn")]
    StartGitHubSignIn,
    #[serde(rename = "verifyGitHubSignIn")]
    VerifyGitHubSignIn,
    #[serde(rename = "disconnectGitHub")]
    DisconnectGitHub,
    #[serde(rename = "completeGitHubInstallation")]
    CompleteGitHubInstallation,
    #[serde(rename = "disconnectGitHubInstallation")]
    DisconnectGitHubInstallation,
    #[serde(rename = "receiveGitHubWebhook")]
    ReceiveGitHubWebhook,
    #[serde(rename = "listInstallations")]
    ListInstallations,
    #[serde(rename = "installGitHubApp")]
    InstallGitHubApp,
    #[serde(rename = "listRepositories")]
    ListRepositories,
    #[serde(rename = "listConfigPaths")]
    ListConfigPaths,
    #[serde(rename = "listWorkspaces")]
    ListWorkspaces,
    #[serde(rename = "createWorkspace")]
    CreateWorkspace,
    #[serde(rename = "suggestWorkspaceSlug")]
    SuggestWorkspaceSlug,
    #[serde(rename = "getWorkspace")]
    GetWorkspace,
    #[serde(rename = "getWorkspaceBySlug")]
    GetWorkspaceBySlug,
    #[serde(rename = "updateWorkspace")]
    UpdateWorkspace,
    #[serde(rename = "deleteWorkspace")]
    DeleteWorkspace,
    #[serde(rename = "listMembers")]
    ListMembers,
    #[serde(rename = "inviteMember")]
    InviteMember,
    #[serde(rename = "updateMember")]
    UpdateMember,
    #[serde(rename = "removeMember")]
    RemoveMember,
    #[serde(rename = "listProjects")]
    ListProjects,
    #[serde(rename = "createProject")]
    CreateProject,
    #[serde(rename = "suggestProjectSlug")]
    SuggestProjectSlug,
    #[serde(rename = "getProject")]
    GetProject,
    #[serde(rename = "getProjectBySlug")]
    GetProjectBySlug,
    #[serde(rename = "updateProject")]
    UpdateProject,
    #[serde(rename = "deleteProject")]
    DeleteProject,
    #[serde(rename = "listPersonalApiKeys")]
    ListPersonalApiKeys,
    #[serde(rename = "createPersonalApiKey")]
    CreatePersonalApiKey,
    #[serde(rename = "revokePersonalApiKey")]
    RevokePersonalApiKey,
    #[serde(rename = "listProjectApiKeys")]
    ListProjectApiKeys,
    #[serde(rename = "createProjectApiKey")]
    CreateProjectApiKey,
    #[serde(rename = "revokeProjectApiKey")]
    RevokeProjectApiKey,
    #[serde(rename = "listPublishTargets")]
    ListPublishTargets,
    #[serde(rename = "listProjectGrants")]
    ListProjectGrants,
    #[serde(rename = "createProjectGrant")]
    CreateProjectGrant,
    #[serde(rename = "updateProjectGrant")]
    UpdateProjectGrant,
    #[serde(rename = "removeProjectGrant")]
    RemoveProjectGrant,
    #[serde(rename = "listBranches")]
    ListBranches,
    #[serde(rename = "listPullRequests")]
    ListPullRequests,
    #[serde(rename = "listPublications")]
    ListPublications,
    #[serde(rename = "getPublication")]
    GetPublication,
    #[serde(rename = "listScreens")]
    ListScreens,
    #[serde(rename = "getShareLink")]
    GetShareLink,
    #[serde(rename = "listHistory")]
    ListHistory,
    #[serde(rename = "getBuild")]
    GetBuild,
    #[serde(rename = "listBuildLog")]
    ListBuildLog,
    #[serde(rename = "requestBuild")]
    RequestBuild,
    #[serde(rename = "cancelBuild")]
    CancelBuild,
    #[serde(rename = "uploadAgentAttachment")]
    UploadAgentAttachment,
    #[serde(rename = "createAgentBranch")]
    CreateAgentBranch,
    #[serde(rename = "createAgentBranchSession")]
    CreateAgentBranchSession,
    #[serde(rename = "getAgentBranch")]
    GetAgentBranch,
    #[serde(rename = "listAgentBranches")]
    ListAgentBranches,
    #[serde(rename = "listAgentSessions")]
    ListAgentSessions,
    #[serde(rename = "getAgentSession")]
    GetAgentSession,
    #[serde(rename = "getAgentSessionAttachment")]
    GetAgentSessionAttachment,
    /// Read the current diff of a file listed in a stored turn end.
    #[serde(rename = "getAgentTurnFileDiff")]
    GetAgentTurnFileDiff,
    #[serde(rename = "listAgentSessionEvents")]
    ListAgentSessionEvents,
    #[serde(rename = "sendAgentSessionMessage")]
    SendAgentSessionMessage,
    #[serde(rename = "stopAgentSessionTurn")]
    StopAgentSessionTurn,
    /// Open an agent branch's pull request into its start branch.
    #[serde(rename = "openAgentBranchPullRequest")]
    OpenAgentBranchPullRequest,
    /// Record that a reader shows an agent branch, for the pause of its sandbox.
    #[serde(rename = "reportAgentBranchReader")]
    ReportAgentBranchReader,
    /// Hide a session's tab for the reader.
    #[serde(rename = "hideAgentSessionTab")]
    HideAgentSessionTab,
    /// Show a session's tab again for the reader.
    #[serde(rename = "showAgentSessionTab")]
    ShowAgentSessionTab,
    #[serde(rename = "listStartBranches")]
    ListStartBranches,
    /// Start, resume or return the view sandbox of a reference.
    #[serde(rename = "startViewSandbox")]
    StartViewSandbox,
    #[serde(rename = "getViewSandbox")]
    GetViewSandbox,
    /// Record that a reader shows a view sandbox, for the pause of its sandbox.
    #[serde(rename = "reportViewSandboxReader")]
    ReportViewSandboxReader,
    /// Issue a one-use grant for a view sandbox's session host.
    #[serde(rename = "issueViewSandboxScreenGrant")]
    IssueViewSandboxScreenGrant,
    #[serde(rename = "listAccountAgentLogins")]
    ListAccountAgentLogins,
    #[serde(rename = "setAccountAgentLogin")]
    SetAccountAgentLogin,
    #[serde(rename = "removeAccountAgentLogin")]
    RemoveAccountAgentLogin,
    #[serde(rename = "listWorkspaceAgentLogins")]
    ListWorkspaceAgentLogins,
    #[serde(rename = "setWorkspaceAgentLogin")]
    SetWorkspaceAgentLogin,
    #[serde(rename = "removeWorkspaceAgentLogin")]
    RemoveWorkspaceAgentLogin,
    #[serde(rename = "listCommentThreads")]
    ListCommentThreads,
    #[serde(rename = "createCommentThread")]
    CreateCommentThread,
    #[serde(rename = "getCommentThread")]
    GetCommentThread,
    #[serde(rename = "resolveCommentThread")]
    ResolveCommentThread,
    #[serde(rename = "replyToCommentThread")]
    ReplyToCommentThread,
    #[serde(rename = "editComment")]
    EditComment,
    #[serde(rename = "deleteComment")]
    DeleteComment,
    #[serde(rename = "getReview")]
    GetReview,
    #[serde(rename = "approvePublication")]
    ApprovePublication,
    #[serde(rename = "withdrawApproval")]
    WithdrawApproval,
    #[serde(rename = "listReviewAudit")]
    ListReviewAudit,
    #[serde(rename = "verifyMagicLink")]
    VerifyMagicLink,
    #[serde(rename = "updateAccount")]
    UpdateAccount,
    #[serde(rename = "sendFeedback")]
    SendFeedback,
    #[serde(rename = "acceptInvitation")]
    AcceptInvitation,
    #[serde(rename = "getBilling")]
    GetBilling,
    #[serde(rename = "setAgentOverageLimit")]
    SetAgentOverageLimit,
    #[serde(rename = "startCheckout")]
    StartCheckout,
    #[serde(rename = "openBillingPortal")]
    OpenBillingPortal,
    #[serde(rename = "receiveBillingWebhook")]
    ReceiveBillingWebhook,
}

impl Operation {
    /// Decode the operation ID with the same names used by the contract.
    pub fn parse(id: &str) -> Result<Self, Error> {
        Self::deserialize(StrDeserializer::new(id))
    }
}
