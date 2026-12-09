//! Exact per-answer costing at the provider's list prices.

use serde_json::{Map, Value};

use super::model::{ModelUsage, TokenUsage};
use super::price_table::{TokenPrices, token_prices, with_us_inference};

/// One US cent in the ledger's unit.
pub const NANOCENTS_PER_CENT: i64 = 1_000_000_000;

/// Price the quantities reported in an answer in nanocents.
pub fn model_cost_nanocents(usage: &ModelUsage) -> i64 {
    let raw = RawPriceInputs::from_json(usage.provider_usage.as_deref());
    let tokens = Counts::from_usage(usage.tokens, &raw);
    let prices = token_prices(usage.model.as_deref(), raw.fast, tokens.prompt());
    let token_cost = tokens.cost(prices);
    let token_cost = if raw.us_inference {
        with_us_inference(token_cost)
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

#[cfg(test)]
#[path = "../_tests_/pricing_tests.rs"]
mod tests;
