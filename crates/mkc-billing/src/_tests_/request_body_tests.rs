//! The shapes of a request body that the reader takes, and the fields that
//! make a body unreadable. The costs are worked by hand from the list prices
//! per token in nanocents.

use crate::agent_usage::{LARGEST_BODY_BYTES, UnboundedRequest, largest_request_cost};

/// The shapes of the requests that Claude Code 2.1.318 sends, from three
/// recorded runs: system blocks, deferred tools, adaptive thinking, a
/// clearing context edit, system messages of the conversation, thinking,
/// tool uses, tool references, an image in a tool result, an effort change
/// and a tool addition.
const CLAUDE_CODE_SHAPES: &str = concat!(
    r#"{"model":"claude-sonnet-5-5","max_tokens":64,"#,
    r#""system":[{"type":"text","text":"Mokly edits mockups."},{"type":"text","text":"Stay in the project.","cache_control":{"type":"ephemeral","ttl":"1h"}}],"#,
    r#""tools":[{"name":"Read","description":"Read a file.","input_schema":{"type":"object"}},{"name":"Later","description":"A tool to load.","input_schema":{"type":"object"},"defer_loading":true}],"#,
    r#""metadata":{"user_id":"u"},"thinking":{"type":"adaptive","display":"updates"},"#,
    r#""context_management":{"edits":[{"type":"clear_thinking_20251015","keep":"all"}]},"#,
    r#""output_config":{"effort":"high"},"stream":true,"#,
    r#""messages":["#,
    r#"{"role":"user","content":[{"type":"text","text":"Fix the header."}]},"#,
    r#"{"role":"system","content":"Primary working directory: /work"},"#,
    r#"{"role":"assistant","content":[{"type":"thinking","thinking":"","signature":"c2ln"},{"type":"tool_use","id":"t1","name":"ToolSearch","input":{"query":"select:Later"}},{"type":"tool_use","id":"t2","name":"Read","input":{"file_path":"/work/a.png"}}]},"#,
    r#"{"role":"user","content":[{"type":"tool_result","tool_use_id":"t1","content":[{"type":"tool_reference","tool_name":"Later"}]},"#,
    r#"{"type":"tool_result","tool_use_id":"t2","content":[{"type":"text","text":"Image read"},{"type":"image","source":{"type":"base64","media_type":"image/png","data":"QUJDRA=="}}]},"#,
    r#"{"type":"text","text":"Go on.","cache_control":{"type":"ephemeral"}}]},"#,
    r#"{"role":"system","content":[],"output_config":{"effort":"medium"}},"#,
    r#"{"role":"system","content":[{"type":"tool_addition","tool":{"type":"tool_reference","name":"Later"}}]}"#,
    r#"]}"#
);

#[test]
fn the_request_shapes_of_claude_code_stay_bounded() {
    // 1 532 bytes less the 8 bytes of image data, one image of 5 000 tokens
    // and the overhead: 16 524 × 400 000, plus 64 × 1 000 000.
    assert_eq!(
        largest_request_cost(CLAUDE_CODE_SHAPES.as_bytes()),
        Ok(6_673_600_000)
    );
}

#[test]
fn a_search_result_with_a_url_source_stays_bounded() {
    let body = concat!(
        r#"{"model":"claude-sonnet-5-5","max_tokens":10,"messages":[{"role":"user","content":[{"type":"tool_result","tool_use_id":"t","content":["#,
        r#"{"type":"search_result","source":"https://example.com/notes","title":"Notes","content":[{"type":"text","text":"A line."}],"citations":{"enabled":true}}]}]}]}"#
    );
    // (291 + 10 000) × 400 000 plus 10 × 1 000 000.
    assert_eq!(largest_request_cost(body.as_bytes()), Ok(4_126_400_000));
}

#[test]
fn a_field_that_the_reader_does_not_name_makes_the_body_unreadable() {
    for fields in [
        r#""messages":[],"thread":{"id":"thread_1"}"#,
        r#""messages":[],"fallbacks":"default""#,
        r#""messages":[],"service_tier":"auto""#,
        r#""messages":[{"role":"system","content":[],"tools":[{"type":"web_search_20260209","name":"web_search"}]}]"#,
        r#""messages":[],"context_management":{"edits":[],"trigger":{}}"#,
    ] {
        let body = format!(r#"{{"model":"claude-sonnet-5-5","max_tokens":10,{fields}}}"#);
        assert_eq!(
            largest_request_cost(body.as_bytes()),
            Err(UnboundedRequest::Unreadable),
            "{fields}"
        );
    }
}

#[test]
fn the_input_is_capped_at_the_context_of_the_model() {
    let text = "a".repeat(1_200_000);
    let long = format!(
        r#"{{"model":"claude-sonnet-5-5","max_tokens":10,"messages":[{{"role":"user","content":"{text}"}}]}}"#
    );
    let short_context = format!(
        r#"{{"model":"claude-haiku-4-5","max_tokens":10,"messages":[{{"role":"user","content":"{}"}}]}}"#,
        &text[..300_000]
    );
    // Claude Sonnet 5.5 reads 1 000 000 tokens at most: 1 000 000 × 400 000
    // plus 10 × 1 000 000.
    assert_eq!(largest_request_cost(long.as_bytes()), Ok(400_010_000_000));
    // Claude Haiku 4.5 reads 200 000 tokens at most: 200 000 × 200 000 plus
    // 10 × 500 000.
    assert_eq!(
        largest_request_cost(short_context.as_bytes()),
        Ok(40_005_000_000)
    );
}

#[test]
fn a_body_larger_than_the_provider_takes_is_refused_before_it_is_read() {
    let request = r#"{"model":"claude-sonnet-5-5","max_tokens":10,"messages":[]}"#;
    let mut largest = request.to_owned();
    largest.push_str(&" ".repeat(LARGEST_BODY_BYTES - request.len()));
    let mut larger = largest.clone();
    larger.push(' ');

    // The whitespace is no input: (59 + 10 000) × 400 000 plus 10 × 1 000 000.
    assert_eq!(largest_request_cost(largest.as_bytes()), Ok(4_033_600_000));
    assert_eq!(
        largest_request_cost(larger.as_bytes()),
        Err(UnboundedRequest::TooLarge)
    );
}

#[test]
fn context_edits_that_only_clear_stay_bounded() {
    let body = r#"{"model":"claude-sonnet-5-5","max_tokens":10,"messages":[],"context_management":{"edits":[{"type":"clear_tool_uses_20250919"},{"type":"clear_thinking_20251015","keep":"all"}]}}"#;
    // (176 + 10 000) × 400 000 plus 10 × 1 000 000.
    assert_eq!(largest_request_cost(body.as_bytes()), Ok(4_080_400_000));
}
