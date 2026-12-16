//! The shape of the favourites save and the list that it keeps.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json};

use super::AgentFavourites;

fn saved(body: Value) -> Value {
    let favourites = serde_json::from_value::<AgentFavourites>(body).unwrap();
    serde_json::to_value(favourites.into_saved()).unwrap()
}

fn choice(agent: &str, model: &str, effort: &str) -> Value {
    json!({"agent": agent, "model": model, "effort": effort})
}

#[test]
fn save_keeps_the_first_of_each_model_and_effort_then_the_first_five() {
    let body = json!({"favourites": [
        choice("claude", "claude-opus-5-5", "high"),
        choice("claude", "claude-opus-5-5", "max"),
        choice("codex", "claude-opus-5-5", "high"),
        choice("claude", "claude-sonnet-5-5", "medium"),
        choice("codex", "gpt-6.2-sol", "high"),
        choice("claude", "claude-opus-5-5", "max"),
        choice("claude", "claude-opus-5-1", "max"),
        choice("codex", "gpt-6.2-astra", "low"),
    ]});
    assert_eq!(
        saved(body),
        json!({"favourites": [
            choice("claude", "claude-opus-5-5", "high"),
            choice("claude", "claude-opus-5-5", "max"),
            choice("claude", "claude-sonnet-5-5", "medium"),
            choice("codex", "gpt-6.2-sol", "high"),
            choice("claude", "claude-opus-5-1", "max"),
        ]})
    );
    assert_eq!(saved(json!({"favourites": []})), json!({"favourites": []}));
}

#[test]
fn save_refuses_a_body_of_another_shape() {
    for body in [
        json!({}),
        json!({"favourites": null}),
        json!({"favourites": [], "extra": true}),
        json!({"favourites": [{"model": "claude-opus-5-5", "effort": "high"}]}),
        json!({"favourites": [choice("gemini", "claude-opus-5-5", "high")]}),
        json!({"favourites": [choice("claude", "", "high")]}),
        json!({"favourites": [{"agent": "claude", "effort": "high"}]}),
        json!({"favourites": [choice("claude", "claude-opus-5-5", "none")]}),
        json!({"favourites": [{"agent": "claude", "model": "claude-opus-5-5"}]}),
        json!({"favourites": [{
            "agent": "claude", "model": "claude-opus-5-5", "effort": "high", "label": "Opus"
        }]}),
    ] {
        assert!(
            serde_json::from_value::<AgentFavourites>(body.clone()).is_err(),
            "{body}"
        );
    }
}
