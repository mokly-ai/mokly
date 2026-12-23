//! The response fields that serde leaves out instead of sending null.

/// Each schema pointer and the property that its serialized values omit when it is absent.
pub const OMITTED: [(&str, &str); 7] = [
    ("/components/schemas/AgentPool", "overageUnavailable"),
    ("/components/schemas/Anchor", "elementPath"),
    ("/components/schemas/ContextElement", "stepIndex"),
    ("/components/schemas/ContextFrame", "stepIndex"),
    ("/components/schemas/ContextFrame", "viewport"),
    ("/components/schemas/ProjectGrant", "version"),
    ("/components/schemas/UploadPlan", "blobEncodings"),
];
