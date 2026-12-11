//! A resolved credential and the actor used by project policies.

use mkc_domain::ids::{ProjectId, TokenId, UserId};
use mkc_store_interface::api_key::{ApiKey, KeyOwner};
use mkc_store_interface::oauth::OAuthLogin;
use mkc_store_interface::user::User;
use uuid::Uuid;

use crate::oauth_access::AccessTokenDigest;
use crate::scopes::{Scope, ScopeSet};
use crate::service::SessionIdentity;

/// Credential-specific data from the authentication check point.
#[derive(Clone, Debug)]
pub enum CredentialKind {
    /// A browser session cookie.
    Session(Box<SessionIdentity>),
    /// OAuth access token and the login and user it represents.
    OAuth {
        /// ID of the login authorized by the user.
        login_id: Uuid,
        /// User who approved the login.
        user: User,
        /// Token binding for transaction-local upload rechecks.
        access: AccessTokenDigest,
    },
    /// A personal API key and the user it acts as.
    PersonalApiKey(User, Option<Vec<ProjectId>>),
    /// A project API key and the only project it can access.
    ProjectApiKey(ProjectId),
}

/// An authenticated caller and the exact capabilities of its credential.
#[derive(Clone, Debug)]
pub struct Identity {
    /// Credential kind and the subject it authenticates.
    pub credential_kind: CredentialKind,
    /// Scopes granted to this credential.
    pub scopes: ScopeSet,
    /// Stored key identity for transaction-local upload rechecks.
    pub key_id: Option<TokenId>,
}

impl From<SessionIdentity> for Identity {
    fn from(session: SessionIdentity) -> Self {
        Self {
            scopes: session.scopes,
            credential_kind: CredentialKind::Session(Box::new(session)),
            key_id: None,
        }
    }
}

impl Identity {
    pub(crate) fn for_oauth(login: OAuthLogin, user: User, access: AccessTokenDigest) -> Self {
        Self {
            credential_kind: CredentialKind::OAuth {
                login_id: login.id,
                user,
                access,
            },
            scopes: login.scopes,
            key_id: None,
        }
    }

    pub(crate) fn for_key(key: ApiKey, user: Option<User>) -> Option<Self> {
        let credential_kind = match key.owner {
            KeyOwner::Personal(_) => CredentialKind::PersonalApiKey(user?, key.project_ids),
            KeyOwner::Project(project) => CredentialKind::ProjectApiKey(project),
        };
        Some(Self {
            credential_kind,
            scopes: key.scopes,
            key_id: Some(key.id),
        })
    }

    /// The verified user of a session, OAuth login or personal key.
    pub fn user(&self) -> Option<&User> {
        match &self.credential_kind {
            CredentialKind::Session(identity) => Some(&identity.user),
            CredentialKind::OAuth { user, .. } | CredentialKind::PersonalApiKey(user, _) => {
                Some(user)
            }
            CredentialKind::ProjectApiKey(_) => None,
        }
    }

    /// Login of the access token, when this request uses one.
    pub fn oauth_login(&self) -> Option<Uuid> {
        match &self.credential_kind {
            CredentialKind::OAuth { login_id, .. } => Some(*login_id),
            _ => None,
        }
    }

    /// The session on a browser-bound request.
    pub fn session(&self) -> Option<&SessionIdentity> {
        match &self.credential_kind {
            CredentialKind::Session(identity) => Some(identity),
            _ => None,
        }
    }

    /// The actor and its project restrictions for service authorization.
    pub fn actor(&self) -> Actor {
        match &self.credential_kind {
            CredentialKind::Session(identity) => Actor::User(identity.user.id),
            CredentialKind::OAuth { user, .. } => Actor::OAuth(user.id, self.scopes),
            CredentialKind::PersonalApiKey(user, projects) => {
                Actor::PersonalKey(user.id, projects.clone(), self.scopes)
            }
            CredentialKind::ProjectApiKey(project) => Actor::ProjectKey(*project, self.scopes),
        }
    }
}

/// Subject and project boundary passed to service-level role checks.
#[derive(Clone, Debug, Default)]
pub enum Actor {
    /// A request without a credential.
    #[default]
    Anonymous,
    /// A user without a credential-level project restriction.
    User(UserId),
    /// A user acting within the scopes of an OAuth login.
    OAuth(UserId, ScopeSet),
    /// A user credential with its project restriction and selected scopes.
    PersonalKey(UserId, Option<Vec<ProjectId>>, ScopeSet),
    /// A credential that can act only for this project without a user role.
    ProjectKey(ProjectId, ScopeSet),
}

impl From<Option<UserId>> for Actor {
    fn from(user: Option<UserId>) -> Self {
        user.map_or(Self::Anonymous, Self::User)
    }
}

impl Actor {
    /// Return the actor's user, if it has one.
    pub fn user_id(&self) -> Option<UserId> {
        match self {
            Self::User(id) | Self::OAuth(id, _) | Self::PersonalKey(id, _, _) => Some(*id),
            _ => None,
        }
    }

    /// Check the credential's project limit before consulting roles.
    pub fn permits_project(&self, id: ProjectId) -> bool {
        match self {
            Self::ProjectKey(project, _) => *project == id,
            Self::PersonalKey(_, projects, _) => projects
                .as_ref()
                .is_none_or(|projects| projects.contains(&id)),
            Self::Anonymous | Self::User(_) | Self::OAuth(..) => true,
        }
    }

    /// Check one scope when projecting capabilities or mixed-resource lists.
    pub fn has_scope(&self, scope: Scope) -> bool {
        match self {
            Self::Anonymous => false,
            Self::User(_) => true,
            Self::OAuth(_, scopes)
            | Self::PersonalKey(_, _, scopes)
            | Self::ProjectKey(_, scopes) => scopes.contains(scope),
        }
    }

    /// Whether the actor may address projects beyond a fixed list.
    pub fn unrestricted_projects(&self) -> bool {
        matches!(
            self,
            Self::Anonymous | Self::User(_) | Self::OAuth(..) | Self::PersonalKey(_, None, _)
        )
    }

    /// Return the project of a project key.
    pub fn owned_project(&self) -> Option<ProjectId> {
        match self {
            Self::ProjectKey(project, _) => Some(*project),
            _ => None,
        }
    }
}
