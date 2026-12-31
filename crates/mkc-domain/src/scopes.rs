//! The ordered scope inventory and the scopes held by a credential.

use std::str::FromStr;

use serde::{Deserialize, Serialize};

macro_rules! define_scopes {
    ($($(#[$doc:meta])* $scope:ident = $wire:literal),+ $(,)?) => {
        /// One operation capability granted to a credential.
        #[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
        #[repr(u8)]
        pub enum Scope {
            $($(#[$doc])* #[serde(rename = $wire)] $scope,)+
        }

        impl Scope {
            /// Every scope in protocol order.
            pub const ALL: &[Self] = &[$(Self::$scope),+];

            /// Stable spelling in the protocol and database.
            pub const fn as_str(self) -> &'static str {
                match self {
                    $(Self::$scope => $wire,)+
                }
            }
        }

        impl FromStr for Scope {
            type Err = InvalidScope;

            fn from_str(value: &str) -> Result<Self, Self::Err> {
                match value {
                    $($wire => Ok(Self::$scope),)+
                    _ => Err(InvalidScope),
                }
            }
        }
    };
}

define_scopes!(
    /// `account:read`.
    AccountRead = "account:read",
    /// `account:write`.
    AccountWrite = "account:write",
    /// `workspaces:read`.
    WorkspacesRead = "workspaces:read",
    /// `workspaces:write`.
    WorkspacesWrite = "workspaces:write",
    /// `members:read`.
    MembersRead = "members:read",
    /// `members:write`.
    MembersWrite = "members:write",
    /// `projects:read`.
    ProjectsRead = "projects:read",
    /// `projects:write`.
    ProjectsWrite = "projects:write",
    /// `publications:read`.
    PublicationsRead = "publications:read",
    /// `publish`.
    Publish = "publish",
    /// `builds:read`.
    BuildsRead = "builds:read",
    /// `builds:write`.
    BuildsWrite = "builds:write",
    /// `reviews:read`.
    ReviewsRead = "reviews:read",
    /// `reviews:write`.
    ReviewsWrite = "reviews:write",
    /// `github:read`.
    GitHubRead = "github:read",
    /// `github:write`.
    GitHubWrite = "github:write",
    /// `billing:read`.
    BillingRead = "billing:read",
    /// `billing:write`.
    BillingWrite = "billing:write",
    /// `keys:read`.
    KeysRead = "keys:read",
    /// `keys:write`.
    KeysWrite = "keys:write",
    /// `agents:read`.
    AgentsRead = "agents:read",
    /// `agents:write`.
    AgentsWrite = "agents:write",
    /// `threads:read`.
    ThreadsRead = "threads:read",
    /// `threads:write`.
    ThreadsWrite = "threads:write",
);

/// A scope outside the protocol inventory.
#[derive(Debug, thiserror::Error)]
#[error("[mkc-domain/scopes] unknown scope")]
pub struct InvalidScope;

impl Scope {
    /// Whether a personal key may hold this scope.
    pub const fn allows_personal_key(self) -> bool {
        !matches!(self, Self::KeysWrite)
    }

    /// Whether a project key may hold this scope.
    pub const fn allows_project_key(self) -> bool {
        matches!(
            self,
            Self::Publish
                | Self::PublicationsRead
                | Self::ProjectsRead
                | Self::BuildsRead
                | Self::BuildsWrite
        )
    }

    const fn bit(self) -> u32 {
        1 << self as u8
    }

    /// The bits of this scope and of the scope that it includes. A message to Claude makes the
    /// thread of its branch, so each agent scope includes the thread scope of its kind.
    const fn bits(self) -> u32 {
        let included = match self {
            Self::AgentsRead => Self::ThreadsRead.bit(),
            Self::AgentsWrite => Self::ThreadsWrite.bit(),
            _ => 0,
        };
        self.bit() | included
    }
}

/// The scopes granted to one credential, with the scopes that they include.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ScopeSet(u32);

impl ScopeSet {
    /// Return the set granted to a browser session.
    pub fn all() -> Self {
        Scope::ALL.iter().copied().collect()
    }

    /// Return the selected scopes in protocol order.
    pub fn iter(self) -> impl Iterator<Item = Scope> {
        Scope::ALL
            .iter()
            .copied()
            .filter(move |scope| self.contains(*scope))
    }

    /// Check for this exact scope.
    pub const fn contains(self, scope: Scope) -> bool {
        self.0 & scope.bit() != 0
    }
}

impl FromIterator<Scope> for ScopeSet {
    fn from_iter<T: IntoIterator<Item = Scope>>(scopes: T) -> Self {
        Self(
            scopes
                .into_iter()
                .fold(0, |bits, scope| bits | scope.bits()),
        )
    }
}

#[cfg(test)]
#[path = "_tests_/scopes_tests.rs"]
mod scopes_tests;
