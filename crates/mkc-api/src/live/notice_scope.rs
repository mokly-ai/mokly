//! Scope requirements for the kinds of stored records named in live notices.

use mkc_auth::scopes::{Scope, ScopeSet};
use serde::Deserialize;
use serde::de::value::{Error, StrDeserializer};

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
enum NoticeKind {
    AgentBranch,
    AgentSession,
    AgentEvent,
    Build,
    BuildLog,
    ConnectLink,
}

impl NoticeKind {
    fn scope(self) -> Scope {
        match self {
            Self::AgentBranch | Self::AgentSession | Self::AgentEvent => Scope::AgentsRead,
            Self::Build | Self::BuildLog => Scope::BuildsRead,
            Self::ConnectLink => Scope::ProjectsRead,
        }
    }
}

/// Permit each known kind only for a credential with its read scope.
pub(super) fn permits(scopes: ScopeSet, kind: &str) -> bool {
    NoticeKind::deserialize(StrDeserializer::<Error>::new(kind))
        .is_ok_and(|kind| scopes.contains(kind.scope()))
}
