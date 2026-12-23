//! The response fields that serde leaves out instead of sending null.

/// Each schema pointer and the property that its serialized values omit when it is absent.
pub const OMITTED: [(&str, &str); 9] = [
    ("/components/schemas/AgentPool", "overageUnavailable"),
    ("/components/schemas/Anchor", "elementPath"),
    ("/components/schemas/OAuthLoginView", "host"),
    ("/components/schemas/OAuthLoginView", "name"),
    ("/components/schemas/OAuthLoginView", "verified"),
    ("/components/schemas/OAuthTokenView", "account"),
    ("/components/schemas/OAuthTokenView", "login_expires_at"),
    ("/components/schemas/ProjectGrant", "version"),
    ("/components/schemas/UploadPlan", "blobEncodings"),
];
