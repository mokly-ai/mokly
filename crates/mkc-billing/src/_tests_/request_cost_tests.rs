//! The largest cost of a model request body, worked by hand from the list
//! prices per token in nanocents.

use crate::agent_usage::{UnboundedRequest, largest_request_cost};

/// A text request of 105 bytes for Claude Sonnet 5.5.
const PLAIN: &str = r#"{"model":"claude-sonnet-5-5","max_tokens":1000,"messages":[{"role":"user","content":"Edit the header."}]}"#;

#[test]
fn a_text_request_costs_its_bytes_and_the_overhead_at_the_highest_input_price() {
    // (105 + 10 000) × 400 000, the 1-hour cache write, plus 1 000 × 1 000 000.
    assert_eq!(largest_request_cost(PLAIN.as_bytes()), Ok(5_042_000_000));
}

#[test]
fn whitespace_between_the_json_values_adds_no_cost() {
    let padded = "{\n  \"model\": \"claude-sonnet-5-5\",\n\t\"max_tokens\": 1000,\r\n  \"messages\": [ { \"role\": \"user\", \"content\": \"Say \\\"hi there\\\" twice.\" } ]\n}";
    // The compact form has 112 bytes, the spaces of the text included:
    // (112 + 10 000) × 400 000 plus 1 000 × 1 000 000.
    assert_eq!(largest_request_cost(padded.as_bytes()), Ok(5_044_800_000));
}

#[test]
fn an_image_costs_its_token_cap_in_place_of_its_inline_data() {
    let body = concat!(
        r#"{"model":"claude-sonnet-5-5","max_tokens":1000,"messages":["#,
        r#"{"role":"user","content":[{"type":"image","source":{"type":"base64","#,
        r#""media_type":"image/png","data":"QUJD"}},{"type":"text","text":"Fix it."}]},"#,
        r#"{"role":"assistant","content":[{"type":"tool_use","id":"t","name":"render","input":{}}]},"#,
        r#"{"role":"user","content":[{"type":"tool_result","tool_use_id":"t","content":["#,
        r#"{"type":"image","source":{"type":"base64","media_type":"image/png","data":"QUJDREVG"}}]}]}]}"#
    );
    // 461 bytes less the 12 bytes of data, two images of 5 000 tokens and
    // the overhead: 20 449 × 400 000, plus 1 000 × 1 000 000.
    assert_eq!(largest_request_cost(body.as_bytes()), Ok(9_179_600_000));
}

#[test]
fn fast_mode_and_us_inference_raise_the_price() {
    let body = r#"{"model":"claude-opus-5-5","max_tokens":2000,"speed":"fast","inference_geo":"us","messages":[{"role":"user","content":"Go."}]}"#;
    // Fast Opus 5.5: (126 + 10 000) × 1 600 000 plus 2 000 × 4 000 000 is
    // 24 201 600 000, and US-only inference costs 1.1 times that.
    assert_eq!(largest_request_cost(body.as_bytes()), Ok(26_621_760_000));
}

#[test]
fn a_model_with_no_known_price_costs_the_highest_price() {
    let body = r#"{"model":"claude-unknown-9","max_tokens":10,"messages":[]}"#;
    // (58 + 10 000) × 2 000 000 plus 10 × 5 000 000.
    assert_eq!(largest_request_cost(body.as_bytes()), Ok(20_166_000_000));
}

#[test]
fn an_input_whose_tokens_the_body_does_not_bound_holds_the_whole_context() {
    for messages in [
        r#"[{"role":"user","content":[{"type":"document","source":{"type":"base64","media_type":"application/pdf","data":"JVBERi0="}}]}]"#,
        r#"[{"role":"user","content":[{"type":"document","source":{"type":"url","url":"https://example.com/a.pdf"}}]}]"#,
        r#"[{"role":"user","content":[{"type":"tool_result","tool_use_id":"t","content":[{"type":"document","source":{"type":"file","file_id":"file_1"}}]}]}]"#,
        r#"[{"role":"assistant","content":[{"type":"compaction","encrypted_content":"c3VtbWFyeQ=="}]}]"#,
        r#"[{"role":"user","content":[{"type":"web_fetch_tool_result","tool_use_id":"s","content":{"type":"web_fetch_result","url":"https://example.com/a.pdf","content":{"type":"document","source":{"type":"base64","media_type":"application/pdf","data":"JVBERi0="}}}}]}]"#,
        r#"[{"role":"user","content":[{"type":"tool_result","tool_use_id":"t","content":{"type":"document","source":{"type":"base64","media_type":"application/pdf","data":"JVBERi0="}}}]}]"#,
    ] {
        let body =
            format!(r#"{{"model":"claude-sonnet-5-5","max_tokens":10,"messages":{messages}}}"#);
        // 1 000 000 tokens of context × 400 000 plus 10 × 1 000 000.
        assert_eq!(
            largest_request_cost(body.as_bytes()),
            Ok(400_010_000_000),
            "{messages}"
        );
    }
    let unknown_model = r#"{"model":"claude-unknown-9","max_tokens":10,"messages":[{"role":"user","content":[{"type":"document","source":{"type":"url","url":"https://example.com/a.pdf"}}]}]}"#;
    // The largest context at the highest prices: 1 000 000 × 2 000 000 plus
    // 10 × 5 000 000.
    assert_eq!(
        largest_request_cost(unknown_model.as_bytes()),
        Ok(2_000_050_000_000)
    );
}

#[test]
fn paid_work_at_the_provider_has_no_largest_cost() {
    let cases = [
        (
            r#""messages":[],"tools":[{"type":"web_search_20250305","name":"web_search"}]"#,
            UnboundedRequest::ProviderTool,
        ),
        (
            r#""messages":[],"mcp_servers":[{"type":"url","url":"https://example.com/mcp","name":"m"}]"#,
            UnboundedRequest::McpServer,
        ),
        (
            r#""messages":[],"container":"container_1""#,
            UnboundedRequest::Container,
        ),
        (
            r#""messages":[{"role":"user","content":[{"type":"container_upload","file_id":"file_1"}]}]"#,
            UnboundedRequest::Container,
        ),
        (
            r#""messages":[],"context_management":{"edits":[{"type":"clear_tool_uses_20250919"},{"type":"compact_20260112"}]}"#,
            UnboundedRequest::Compaction,
        ),
    ];
    for (fields, expected) in cases {
        let body = format!(r#"{{"model":"claude-sonnet-5-5","max_tokens":10,{fields}}}"#);
        assert_eq!(
            largest_request_cost(body.as_bytes()),
            Err(expected),
            "{fields}"
        );
    }
}

#[test]
fn text_documents_client_tools_and_no_mcp_servers_stay_bounded() {
    let body = concat!(
        r#"{"model":"claude-sonnet-5-5","max_tokens":10,"mcp_servers":[],"#,
        r#""tools":[{"name":"edit","input_schema":{"type":"object"}},"#,
        r#"{"type":"custom","name":"read","input_schema":{"type":"object"}},"#,
        r#"{"type":"bash_20250124","name":"bash"}],"#,
        r#""messages":[{"role":"user","content":[{"type":"document","source":{"type":"text","#,
        r#""media_type":"text/plain","data":"Notes"}},{"type":"document","source":{"type":"content","#,
        r#""content":[{"type":"text","text":"More"}]}}]}]}"#
    );
    // (442 + 10 000) × 400 000 plus 10 × 1 000 000.
    assert_eq!(largest_request_cost(body.as_bytes()), Ok(4_186_800_000));
}

#[test]
fn a_body_with_no_readable_model_request_has_no_largest_cost() {
    for body in [
        "not json",
        r#"{"max_tokens":10,"messages":[]}"#,
        r#"{"model":"claude-sonnet-5-5","messages":[]}"#,
        r#"{"model":"claude-sonnet-5-5","max_tokens":0,"messages":[]}"#,
        r#"{"model":"claude-sonnet-5-5","max_tokens":1,"max_tokens":99999,"messages":[]}"#,
        r#"{"model":"claude-sonnet-5-5","max_tokens":10,"messages":[{"role":"user","content":[{"text":"no type"}]}]}"#,
    ] {
        assert_eq!(
            largest_request_cost(body.as_bytes()),
            Err(UnboundedRequest::Unreadable),
            "{body}"
        );
    }
}
