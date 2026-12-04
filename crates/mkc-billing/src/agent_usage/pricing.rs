//! Claude list prices and exact per-answer costing.
//!
//! [Provider list prices](https://platform.claude.com/docs/en/about-claude/pricing)
//! as of 2026-12-04.

use serde_json::{Map, Value};

use super::model::{ModelUsage, TokenUsage};

/// One US cent in the ledger's unit.
pub const NANOCENTS_PER_CENT: i64 = 1_000_000_000;

/// Price the quantities reported in an answer in nanocents.
pub fn model_cost_nanocents(usage: &ModelUsage) -> i64 {
    let raw = RawPriceInputs::from_json(usage.provider_usage.as_deref());
    let tokens = Counts::from_usage(usage.tokens, &raw);
    let model = usage.model.as_deref().and_then(model_price);
    let prices = match (model, raw.fast) {
        (Some(model), false) if model.prefix == "claude-haiku-5-5" && tokens.prompt() > 100_000 => {
            HAIKU_LONG_PROMPT
        }
        (Some(model), false) => model.standard,
        (model, true) => model
            .and_then(|model| model.fast)
            .unwrap_or_else(highest_fast),
        (None, false) => highest_standard(),
    };
    let token_cost = tokens.cost(prices);
    let token_cost = if raw.us_inference {
        (token_cost * 11 + 9) / 10
    } else {
        token_cost
    };
    let search_cost = i128::from(raw.web_search_requests) * i128::from(NANOCENTS_PER_CENT);
    i64::try_from(token_cost + search_cost).unwrap_or(i64::MAX)
}

#[derive(Default)]
struct RawPriceInputs {
    fast: bool,
    us_inference: bool,
    cache_write_5m: u64,
    cache_write_1h: u64,
    web_search_requests: u64,
}

impl RawPriceInputs {
    fn from_json(raw: Option<&str>) -> Self {
        let Some(object) = raw.and_then(|raw| serde_json::from_str::<Map<String, Value>>(raw).ok())
        else {
            return Self::default();
        };
        Self {
            fast: object.get("speed").and_then(Value::as_str) == Some("fast"),
            us_inference: object.get("inference_geo").and_then(Value::as_str) == Some("us"),
            cache_write_5m: Self::count(&object, "cache_creation", "ephemeral_5m_input_tokens"),
            cache_write_1h: Self::count(&object, "cache_creation", "ephemeral_1h_input_tokens"),
            web_search_requests: Self::count(&object, "server_tool_use", "web_search_requests"),
        }
    }

    fn count(object: &Map<String, Value>, key: &str, field: &str) -> u64 {
        object
            .get(key)
            .and_then(|value| value.get(field))
            .and_then(Value::as_u64)
            .unwrap_or_default()
    }
}

struct Counts {
    input: u64,
    cache_write_5m: u64,
    cache_write_1h: u64,
    cache_read: u64,
    output: u64,
}

impl Counts {
    fn from_usage(usage: TokenUsage, raw: &RawPriceInputs) -> Self {
        let hour = usage.cache_write_1h.unwrap_or(raw.cache_write_1h);
        let (cache_write_5m, cache_write_1h) = match usage.cache_write {
            Some(total) => {
                let hour = hour.min(total);
                (total - hour, hour)
            }
            None => (raw.cache_write_5m, hour),
        };
        Self {
            input: usage.input.unwrap_or_default(),
            cache_write_5m,
            cache_write_1h,
            cache_read: usage.cache_read.unwrap_or_default(),
            output: usage.output.unwrap_or_default(),
        }
    }

    fn prompt(&self) -> u128 {
        u128::from(self.input)
            + u128::from(self.cache_read)
            + u128::from(self.cache_write_5m)
            + u128::from(self.cache_write_1h)
    }

    fn cost(&self, rate: TokenPrices) -> i128 {
        i128::from(self.input) * i128::from(rate.input)
            + i128::from(self.cache_write_5m) * i128::from(rate.cache_write_5m)
            + i128::from(self.cache_write_1h) * i128::from(rate.cache_write_1h)
            + i128::from(self.cache_read) * i128::from(rate.cache_read)
            + i128::from(self.output) * i128::from(rate.output)
    }
}

/// List price per million tokens in millicents. For each token this is
/// numerically equal to the price in nanocents.
#[derive(Clone, Copy, Default)]
struct TokenPrices {
    input: i64,
    cache_write_5m: i64,
    cache_write_1h: i64,
    cache_read: i64,
    output: i64,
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
}

impl ModelPrice {
    const fn standard(prefix: &'static str, standard: TokenPrices) -> Self {
        Self {
            prefix,
            standard,
            fast: None,
        }
    }

    const fn with_fast(prefix: &'static str, standard: TokenPrices) -> Self {
        Self {
            prefix,
            standard,
            fast: Some(standard.double()),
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
    ModelPrice::standard("claude-opus-4-5", OPUS_5),
    ModelPrice::standard("claude-sonnet-5-5", SONNET_5_5),
    ModelPrice::standard("claude-sonnet-5", SONNET_5),
    ModelPrice::standard("claude-sonnet-4-6", SONNET_4_6),
    ModelPrice::standard("claude-haiku-5-5", HAIKU_5_5),
    ModelPrice::standard("claude-haiku-4-5", HAIKU_4_5),
];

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

#[cfg(test)]
#[path = "../_tests_/pricing_tests.rs"]
mod tests;
