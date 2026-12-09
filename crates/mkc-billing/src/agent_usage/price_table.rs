//! Claude list prices per million tokens, the choice of the prices of one
//! answer, and the largest context of each model.
//!
//! [Provider list prices](https://platform.claude.com/docs/en/about-claude/pricing)
//! as of 2026-12-04, and the context windows of the provider's
//! [models overview](https://platform.claude.com/docs/en/about-claude/models/overview)
//! as of 2026-12-09.

/// The context of the current Claude models, in tokens.
const LONG_CONTEXT: u64 = 1_000_000;
/// The context of Claude Opus 4.5 and Claude Haiku 4.5, in tokens.
const SHORT_CONTEXT: u64 = 200_000;

/// List price per million tokens in millicents. For each token this is
/// numerically equal to the price in nanocents.
#[derive(Clone, Copy, Default)]
pub(super) struct TokenPrices {
    pub(super) input: i64,
    pub(super) cache_write_5m: i64,
    pub(super) cache_write_1h: i64,
    pub(super) cache_read: i64,
    pub(super) output: i64,
}

impl TokenPrices {
    const fn new(
        input: i64,
        cache_write_5m: i64,
        cache_write_1h: i64,
        cache_read: i64,
        output: i64,
    ) -> Self {
        Self {
            input,
            cache_write_5m,
            cache_write_1h,
            cache_read,
            output,
        }
    }

    const fn double(self) -> Self {
        Self::new(
            self.input * 2,
            self.cache_write_5m * 2,
            self.cache_write_1h * 2,
            self.cache_read * 2,
            self.output * 2,
        )
    }

    /// The highest price of one input token, of any kind.
    pub(super) fn largest_input(self) -> i64 {
        self.input
            .max(self.cache_write_5m)
            .max(self.cache_write_1h)
            .max(self.cache_read)
    }

    fn highest(self, other: Self) -> Self {
        Self::new(
            self.input.max(other.input),
            self.cache_write_5m.max(other.cache_write_5m),
            self.cache_write_1h.max(other.cache_write_1h),
            self.cache_read.max(other.cache_read),
            self.output.max(other.output),
        )
    }
}

struct ModelPrice {
    prefix: &'static str,
    standard: TokenPrices,
    fast: Option<TokenPrices>,
    /// The largest input of one request in tokens. The provider refuses a
    /// larger input.
    context: u64,
}

impl ModelPrice {
    const fn standard(prefix: &'static str, standard: TokenPrices) -> Self {
        Self {
            prefix,
            standard,
            fast: None,
            context: LONG_CONTEXT,
        }
    }

    const fn with_fast(prefix: &'static str, standard: TokenPrices) -> Self {
        Self {
            fast: Some(standard.double()),
            ..Self::standard(prefix, standard)
        }
    }

    const fn short_context(self) -> Self {
        Self {
            context: SHORT_CONTEXT,
            ..self
        }
    }
}

const FABLE_5_2: TokenPrices = TokenPrices::new(800_000, 1_000_000, 1_600_000, 20_000, 4_000_000);
const FABLE_5_1: TokenPrices = TokenPrices::new(1_000_000, 1_250_000, 2_000_000, 25_000, 5_000_000);
const FABLE_5: TokenPrices = TokenPrices::new(1_000_000, 1_250_000, 2_000_000, 100_000, 5_000_000);
const OPUS_5_5: TokenPrices = TokenPrices::new(400_000, 500_000, 800_000, 20_000, 2_000_000);
const OPUS_5: TokenPrices = TokenPrices::new(500_000, 625_000, 1_000_000, 50_000, 2_500_000);
const SONNET_5_5: TokenPrices = TokenPrices::new(200_000, 250_000, 400_000, 10_000, 1_000_000);
const SONNET_5: TokenPrices = TokenPrices::new(200_000, 250_000, 400_000, 20_000, 1_000_000);
const SONNET_4_6: TokenPrices = TokenPrices::new(300_000, 375_000, 600_000, 30_000, 1_500_000);
const HAIKU_5_5: TokenPrices = TokenPrices::new(10_000, 12_500, 20_000, 1_000, 50_000);
const HAIKU_LONG_PROMPT: TokenPrices = TokenPrices::new(50_000, 62_500, 100_000, 5_000, 250_000);
const HAIKU_4_5: TokenPrices = TokenPrices::new(100_000, 125_000, 200_000, 10_000, 500_000);

const PRICES: &[ModelPrice] = &[
    ModelPrice::with_fast("claude-fable-5-2", FABLE_5_2),
    ModelPrice::with_fast("claude-mythos-5-2", FABLE_5_2),
    ModelPrice::standard("claude-fable-5-1", FABLE_5_1),
    ModelPrice::standard("claude-mythos-5-1", FABLE_5_1),
    ModelPrice::standard("claude-fable-5", FABLE_5),
    ModelPrice::standard("claude-mythos-5", FABLE_5),
    ModelPrice::with_fast("claude-opus-5-5", OPUS_5_5),
    ModelPrice::with_fast("claude-opus-5", OPUS_5),
    ModelPrice::standard("claude-opus-4-8", OPUS_5),
    ModelPrice::standard("claude-opus-4-7", OPUS_5),
    ModelPrice::standard("claude-opus-4-6", OPUS_5),
    ModelPrice::standard("claude-opus-4-5", OPUS_5).short_context(),
    ModelPrice::standard("claude-sonnet-5-5", SONNET_5_5),
    ModelPrice::standard("claude-sonnet-5", SONNET_5),
    ModelPrice::standard("claude-sonnet-4-6", SONNET_4_6),
    ModelPrice::standard("claude-haiku-5-5", HAIKU_5_5),
    ModelPrice::standard("claude-haiku-4-5", HAIKU_4_5).short_context(),
];

/// The prices of an answer of `model` with `prompt_tokens` tokens of prompt,
/// in fast mode when `fast`. A model with no known price costs the highest
/// price of the Claude models.
pub(super) fn token_prices(model: Option<&str>, fast: bool, prompt_tokens: u128) -> TokenPrices {
    let model = model.and_then(model_price);
    match (model, fast) {
        (Some(model), false) if model.prefix == "claude-haiku-5-5" && prompt_tokens > 100_000 => {
            HAIKU_LONG_PROMPT
        }
        (Some(model), false) => model.standard,
        (model, true) => model
            .and_then(|model| model.fast)
            .unwrap_or_else(highest_fast),
        (None, false) => highest_standard(),
    }
}

/// The largest input of one request of `model` in tokens. A model with no
/// known context gets the largest context of the Claude models.
pub(super) fn largest_context(model: &str) -> u64 {
    model_price(model).map_or_else(
        || {
            PRICES
                .iter()
                .map(|price| price.context)
                .fold(SHORT_CONTEXT, u64::max)
        },
        |price| price.context,
    )
}

/// A cost with the price of US-only inference, 1.1 times, rounded up to a
/// whole nanocent.
pub(super) fn with_us_inference(cost: i128) -> i128 {
    (cost * 11 + 9) / 10
}

fn model_price(model: &str) -> Option<&'static ModelPrice> {
    PRICES
        .iter()
        .filter(|price| model.strip_prefix(price.prefix).is_some_and(valid_suffix))
        .max_by_key(|price| price.prefix.len())
}

fn valid_suffix(suffix: &str) -> bool {
    let name_suffix = suffix.split_once('[').map_or(suffix, |(date, _)| date);
    name_suffix.is_empty()
        || name_suffix
            .strip_prefix('-')
            .is_some_and(|date| date.len() == 8 && date.bytes().all(|byte| byte.is_ascii_digit()))
}

fn highest_standard() -> TokenPrices {
    PRICES
        .iter()
        .map(|model| model.standard)
        .fold(HAIKU_LONG_PROMPT, TokenPrices::highest)
}

fn highest_fast() -> TokenPrices {
    PRICES
        .iter()
        .filter_map(|model| model.fast)
        .fold(TokenPrices::default(), TokenPrices::highest)
}
