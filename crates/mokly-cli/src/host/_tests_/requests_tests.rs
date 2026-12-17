//! Check which lines get an answer and which action they request.

use mokly_host_protocol::HostRequest;

use super::{Action, Request};

#[test]
fn generated_shell_request_serializes_to_a_readable_start_serve() {
    let bytes = serde_json::to_vec(&HostRequest::StartServe { id: "retry-1" }).unwrap();
    assert_eq!(
        Request::parse(&bytes),
        Some(Request {
            id: "retry-1".into(),
            action: Action::StartServe,
        }),
    );
}

#[test]
fn host_requests_need_a_string_id_and_a_known_type() {
    for (line, expected) in [
        ("{", None),
        (r#"["a","start-serve"]"#, None),
        (r#"{"type":"start-serve"}"#, None),
        (r#"{"id":42,"type":"start-serve"}"#, None),
        (r#"{"id":"a"}"#, Some(("a", Action::Invalid))),
        (
            r#"{"id":"a","type":{"value":4}}"#,
            Some(("a", Action::Invalid)),
        ),
        (r#"{"id":"a","type":1e400}"#, Some(("a", Action::Invalid))),
        (
            r#"{"id":"a","type":"start-serve","type":"start-serve"}"#,
            Some(("a", Action::Invalid)),
        ),
        (
            r#"{"id":"a","type":"start-serve"}"#,
            Some(("a", Action::StartServe)),
        ),
        (
            r#"{"id":"opaque\u001b\n¤","type":"start-serve","unused":{}}"#,
            Some(("opaque\x1b\n¤", Action::StartServe)),
        ),
        (
            r#"{"id":"a","type":"sessions"}"#,
            Some(("a", Action::Unknown)),
        ),
        (
            r#"{"type":"x","id":"1","\uDEAD":0}"#,
            Some(("1", Action::Unknown)),
        ),
        (
            r#"{"type":"start-serve","id":"1","\uDEAD":0}"#,
            Some(("1", Action::StartServe)),
        ),
        ("{\"type\":\"start-serve\",\"id\":\"1\",\"\x01\":0}", None),
    ] {
        let request = Request::parse(line.as_bytes());
        assert_eq!(
            request,
            expected.map(|(id, action)| Request {
                id: id.into(),
                action
            }),
            "{line:?}",
        );
    }
    assert_eq!(Request::parse(b"{\"id\":\"\xff\"}"), None);
}

#[test]
fn host_requests_accept_an_id_larger_than_the_serve_diagnostic_limit() {
    let id = "x".repeat(70_000);
    let input = format!(r#"{{"type":"start-serve","id":"{id}"}}"#);
    assert_eq!(
        Request::parse(input.as_bytes()),
        Some(Request {
            id,
            action: Action::StartServe
        }),
    );
}
