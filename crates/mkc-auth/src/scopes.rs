//! The ordered scope inventory and the scopes held by a credential.

macro_rules! define_scopes {
    ($($(#[$doc:meta])* $scope:ident),+ $(,)?) => {
        /// One operation capability granted to a credential.
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        #[repr(u8)]
        pub enum Scope {
            $($(#[$doc])* $scope,)+
        }

        impl Scope {
            /// Every scope in protocol order.
            pub const ALL: &[Self] = &[$(Self::$scope),+];
        }
    };
}

define_scopes!(
    /// `account:read`.
    AccountRead,
    /// `account:write`.
    AccountWrite,
    /// `workspaces:read`.
    WorkspacesRead,
    /// `workspaces:write`.
    WorkspacesWrite,
    /// `members:read`.
    MembersRead,
    /// `members:write`.
    MembersWrite,
    /// `projects:read`.
    ProjectsRead,
    /// `projects:write`.
    ProjectsWrite,
    /// `publications:read`.
    PublicationsRead,
    /// `publish`.
    Publish,
    /// `builds:read`.
    BuildsRead,
    /// `builds:write`.
    BuildsWrite,
    /// `reviews:read`.
    ReviewsRead,
    /// `reviews:write`.
    ReviewsWrite,
    /// `github:read`.
    GitHubRead,
    /// `github:write`.
    GitHubWrite,
    /// `billing:read`.
    BillingRead,
    /// `billing:write`.
    BillingWrite,
    /// `keys:read`.
    KeysRead,
    /// `keys:write`.
    KeysWrite,
);

impl Scope {
    const fn bit(self) -> u32 {
        1 << self as u8
    }
}

/// The scopes granted to one credential.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ScopeSet(u32);

impl ScopeSet {
    /// Return the set granted to a browser session.
    pub fn all() -> Self {
        Scope::ALL.iter().copied().collect()
    }

    /// Check for this exact scope.
    pub const fn contains(self, scope: Scope) -> bool {
        self.0 & scope.bit() != 0
    }
}

impl FromIterator<Scope> for ScopeSet {
    fn from_iter<T: IntoIterator<Item = Scope>>(scopes: T) -> Self {
        Self(scopes.into_iter().fold(0, |bits, scope| bits | scope.bit()))
    }
}
