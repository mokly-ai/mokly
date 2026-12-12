//! Input from the metered gateway, independent of its transport types.

/// An agent program metered on Mokly credits.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ModelAgent {
    /// A Claude answer.
    Claude,
}

/// Provider data captured for one answer, including any partial usage.
pub struct ModelUsage {
    /// The turn ID from the verified token.
    pub turn_id: String,
    /// The login ID from the verified token.
    pub login_id: String,
    /// The agent program named by the token.
    pub agent: ModelAgent,
    /// The model name as supplied by the provider.
    pub model: Option<String>,
    /// The reported counts, before billing interprets them.
    pub tokens: TokenUsage,
    /// Provider usage object as captured JSON text.
    pub provider_usage: Option<String>,
    /// Provider tool usage object as captured JSON text, when supplied.
    pub provider_tool_usage: Option<String>,
    /// The last provider service tier, when supplied.
    pub service_tier: Option<String>,
    /// The gateway's web search count, when supplied.
    pub web_searches: Option<u64>,
    /// Whether the gateway captured only part of the answer's usage.
    pub partial: bool,
}

/// Each count that the provider supplied. An omitted count is unset.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct TokenUsage {
    /// Uncached prompt tokens.
    pub input: Option<u64>,
    /// Answer tokens.
    pub output: Option<u64>,
    /// Cache hit tokens.
    pub cache_read: Option<u64>,
    /// Total tokens written to the cache.
    pub cache_write: Option<u64>,
    /// Part of the cache writes with a one-hour lifetime.
    pub cache_write_1h: Option<u64>,
}
