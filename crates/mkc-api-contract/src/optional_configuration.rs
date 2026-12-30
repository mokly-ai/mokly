//! The runtime configurations that groups of optional operations need.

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
