//! Fixed-price cases at the gateway usage boundary.

use crate::agent_usage::{ModelAgent, ModelUsage, TokenUsage, model_cost_nanocents};

fn usage(model: &str, tokens: TokenUsage) -> ModelUsage {
    ModelUsage {
        turn_id: "turn-example".into(),
        login_id: "mokly".into(),
        agent: ModelAgent::Claude,
        model: Some(model.into()),
        tokens,
        provider_usage: None,
        provider_tool_usage: None,
        service_tier: None,
        web_searches: None,
        partial: false,
    }
}

#[test]
fn model_prices_apply_to_each_token_category() {
    let tokens = TokenUsage {
        input: Some(1),
        output: Some(1),
        cache_read: Some(1),
        cache_write: Some(2),
        cache_write_1h: Some(1),
    };
    for (model, exact) in [
        ("claude-fable-5-2", 7_420_000),
        ("claude-mythos-5-2", 7_420_000),
        ("claude-fable-5-1", 9_275_000),
        ("claude-mythos-5-1", 9_275_000),
        ("claude-fable-5", 9_350_000),
        ("claude-mythos-5", 9_350_000),
        ("claude-opus-5-5", 3_720_000),
        ("claude-opus-5", 4_675_000),
        ("claude-opus-4-8", 4_675_000),
        ("claude-opus-4-7", 4_675_000),
        ("claude-opus-4-6", 4_675_000),
        ("claude-opus-4-5", 4_675_000),
        ("claude-sonnet-5-5", 1_860_000),
        ("claude-sonnet-5", 1_870_000),
        ("claude-sonnet-4-6", 2_805_000),
        ("claude-haiku-5-5", 93_500),
        ("claude-haiku-4-5", 935_000),
    ] {
        assert_eq!(
            model_cost_nanocents(&usage(model, tokens)),
            exact,
            "{model}"
        );
    }
}

#[test]
fn dated_and_bracketed_names_match_the_longest_complete_prefix() {
    let tokens = TokenUsage {
        input: Some(1),
        ..TokenUsage::default()
    };
    for (model, exact) in [
        ("claude-opus-4-5-20251101", 500_000),
        ("claude-opus-5-5-20261101[1m]", 400_000),
        ("claude-opus-5-5[1m]", 400_000),
        ("claude-opus-5-50", 1_000_000),
        ("claude-opus-5-foo", 1_000_000),
    ] {
        assert_eq!(
            model_cost_nanocents(&usage(model, tokens)),
            exact,
            "{model}"
        );
    }
}

#[test]
fn unknown_and_missing_models_use_the_highest_price_of_each_category() {
    let tokens = TokenUsage {
        input: Some(2),
        output: Some(3),
        cache_read: Some(5),
        cache_write: Some(18),
        cache_write_1h: Some(11),
    };
    let mut answer = usage("new-model", tokens);
    assert_eq!(model_cost_nanocents(&answer), 48_250_000);
    answer.model = Some(String::new());
    assert_eq!(model_cost_nanocents(&answer), 48_250_000);
    answer.model = None;
    assert_eq!(model_cost_nanocents(&answer), 48_250_000);
}

#[test]
fn fast_mode_prices_the_cache_from_the_base_model_ratio() {
    let tokens = TokenUsage {
        input: Some(1),
        output: Some(1),
        cache_read: Some(1),
        cache_write: Some(2),
        cache_write_1h: Some(1),
    };
    for (model, exact) in [
        ("claude-fable-5-2", 14_840_000),
        ("claude-mythos-5-2", 14_840_000),
        ("claude-opus-5-5", 7_440_000),
        ("claude-opus-5", 9_350_000),
        ("claude-sonnet-5", 14_900_000),
        ("unknown", 14_900_000),
    ] {
        let mut answer = usage(model, tokens);
        answer.provider_usage = Some(r#"{"speed":"fast"}"#.into());
        assert_eq!(model_cost_nanocents(&answer), exact, "{model}");
    }
}

#[test]
fn haiku_long_prompt_counts_input_cache_reads_and_both_cache_writes() {
    let mut answer = usage(
        "claude-haiku-5-5",
        TokenUsage {
            input: Some(90_000),
            output: Some(1),
            cache_read: Some(6_000),
            cache_write: Some(4_000),
            cache_write_1h: Some(1_000),
        },
    );
    assert_eq!(model_cost_nanocents(&answer), 963_550_000);
    answer.tokens.cache_write = Some(4_001);
    assert_eq!(model_cost_nanocents(&answer), 4_817_812_500);
}

#[test]
fn raw_cache_writes_supply_both_lifetimes_and_the_typed_total_wins() {
    let mut answer = usage(
        "claude-haiku-5-5",
        TokenUsage {
            input: Some(90_000),
            output: Some(1),
            cache_read: Some(6_000),
            ..TokenUsage::default()
        },
    );
    answer.provider_usage = Some(
        r#"{"cache_creation":{"ephemeral_5m_input_tokens":3001,"ephemeral_1h_input_tokens":1000}}"#
            .into(),
    );
    assert_eq!(model_cost_nanocents(&answer), 4_817_812_500);
    answer.tokens.cache_write = Some(5_000);
    assert_eq!(model_cost_nanocents(&answer), 4_880_250_000);
}

#[test]
fn missing_hour_split_uses_raw_and_an_explicit_split_wins() {
    let mut answer = usage(
        "claude-opus-5",
        TokenUsage {
            cache_write: Some(7),
            ..TokenUsage::default()
        },
    );
    answer.provider_usage = Some(r#"{"cache_creation":{"ephemeral_1h_input_tokens":3}}"#.into());
    assert_eq!(model_cost_nanocents(&answer), 5_500_000);
    answer.tokens.cache_write_1h = Some(0);
    assert_eq!(model_cost_nanocents(&answer), 4_375_000);
    answer.tokens.cache_write_1h = Some(8);
    assert_eq!(model_cost_nanocents(&answer), 7_000_000);
}

#[test]
fn us_inference_applies_to_the_token_subtotal_and_excludes_web_searches() {
    let mut answer = usage(
        "claude-haiku-5-5",
        TokenUsage {
            cache_write: Some(1),
            ..TokenUsage::default()
        },
    );
    answer.provider_usage =
        Some(r#"{"inference_geo":"us","server_tool_use":{"web_search_requests":2}}"#.into());
    assert_eq!(model_cost_nanocents(&answer), 2_000_013_750);
}

#[test]
fn malformed_raw_usage_adds_no_cost_and_partial_counts_are_charged() {
    let mut answer = usage(
        "claude-sonnet-4-6",
        TokenUsage {
            output: Some(4),
            ..TokenUsage::default()
        },
    );
    answer.partial = true;
    for raw in ["[1]", r#""fast""#, r#"{"speed":"fast""#] {
        answer.provider_usage = Some(raw.into());
        assert_eq!(model_cost_nanocents(&answer), 6_000_000);
    }
}
