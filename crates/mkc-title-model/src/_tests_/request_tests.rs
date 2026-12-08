//! The wire shape of a title call, recorded by a loopback server.

#![allow(clippy::unwrap_used)]

use std::time::Duration;

use serde_json::json;

use crate::anthropic::{AnthropicFactory, AnthropicTitleModel, TitleModelFactory};
use crate::model::Answer;
use crate::server::answer_once;
use crate::wire::SYSTEM;

const KEY: &str = "sk-ant-api03-title-test-key";

const ANSWER: &str = r#"{"content":[{"type":"text","text":"Fix the login page"}],
"stop_reason":"end_turn","stop_details":null}"#;

#[test]
fn a_title_call_posts_the_first_four_thousand_characters_to_the_messages_api() {
    let message = format!("{}🙂 and the rest of the message", "é".repeat(3_999));
    let (origin, server) = answer_once(200, &[("content-type", "application/json")], ANSWER);
    let model = AnthropicFactory
        .build(&origin, KEY, Duration::from_secs(20))
        .unwrap();
    assert_eq!(
        model.title(&message).unwrap(),
        Answer::Title("Fix the login page".into())
    );
    let call = server.join().unwrap();
    assert_eq!(call.method, "POST");
    assert_eq!(call.path, "/v1/messages");
    assert_eq!(call.header("x-api-key"), Some(KEY));
    assert_eq!(call.header("anthropic-version"), Some("2026-10-21"));
    assert_eq!(call.header("content-type"), Some("application/json"));
    assert_eq!(
        call.body,
        json!({
            "model": "claude-haiku-5-5",
            "max_tokens": 64,
            "thinking": {"type": "disabled"},
            "output_config": {"effort": "low"},
            "system": SYSTEM,
            "messages": [{"role": "user", "content": format!("{}🙂", "é".repeat(3_999))}],
        })
    );
}

#[test]
fn the_debug_form_of_a_title_request_hides_the_key() {
    let model = AnthropicTitleModel::new("https://api.anthropic.com", KEY, Duration::from_secs(20))
        .unwrap();
    let request = model.request("Fix the login page").unwrap();
    assert_eq!(request.headers()["x-api-key"], KEY);
    assert!(!format!("{:?}", request.headers()).contains(KEY));
}
