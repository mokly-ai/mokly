//! Answers, refusals, failed statuses, timeouts and refused connections of a title call.

#![allow(clippy::unwrap_used)]

use std::net::TcpListener;
use std::sync::Arc;
use std::time::Duration;

use crate::anthropic::{AnthropicFactory, TitleModelFactory};
use crate::model::{Answer, Error, Result, TitleModel};
use crate::server::{answer_once, hold_once};

fn model(origin: &str, limit: Duration) -> Arc<dyn TitleModel> {
    AnthropicFactory
        .build(origin, "sk-ant-api03-title-test-key", limit)
        .unwrap()
}

fn call(
    status: u16,
    headers: &[(&'static str, &'static str)],
    body: &'static str,
) -> Result<Answer> {
    let (origin, server) = answer_once(status, headers, body);
    let answer = model(&origin, Duration::from_secs(20)).title("Fix the login page");
    server.join().unwrap();
    answer
}

#[test]
fn the_title_joins_the_text_blocks_in_order_and_skips_other_blocks() {
    let body = r#"{"content":[
        {"type":"text","text":"\"Fix the "},
        {"type":"thinking","thinking":"","signature":"abc"},
        {"type":"text","text":"login page\"\nwith a second line"}
    ],"stop_reason":"end_turn","stop_details":null}"#;
    assert_eq!(
        call(200, &[], body).unwrap(),
        Answer::Title("Fix the login page".into())
    );
}

#[test]
fn a_refusal_answers_with_its_category() {
    for (body, category) in [
        (
            r#"{"content":[],"stop_reason":"refusal","stop_details":
            {"type":"refusal","category":"cyber","explanation":"Declined."}}"#,
            Some("cyber".to_owned()),
        ),
        (
            r#"{"content":[{"type":"text","text":"Fix"}],"stop_reason":"refusal",
            "stop_details":{"type":"refusal","category":null,"explanation":null}}"#,
            None,
        ),
    ] {
        assert_eq!(call(200, &[], body).unwrap(), Answer::Refusal(category));
    }
}

#[test]
fn an_answer_with_no_text_is_an_empty_answer_that_can_try_again() {
    let body = r#"{"content":[{"type":"text","text":" \n**"}],"stop_reason":"end_turn"}"#;
    let error = call(200, &[], body).unwrap_err();
    assert!(matches!(error, Error::Empty), "{error:?}");
    assert!(error.can_retry());
}

#[test]
fn an_answer_that_does_not_decode_ends_the_tries() {
    let error = call(200, &[], "<html>Bad gateway</html>").unwrap_err();
    assert!(matches!(error, Error::Internal(_)), "{error:?}");
    assert!(!error.can_retry());
}

#[test]
fn each_status_class_says_whether_a_later_try_can_succeed() {
    let retry_after_date = [("retry-after", "Wed, 21 Oct 2026 07:28:00 GMT")];
    for (status, headers, can_retry, retry_after) in [
        (408, &[][..], true, None),
        (409, &[][..], true, None),
        (429, &[("retry-after", "7")][..], true, Some(7)),
        (500, &[][..], true, None),
        (503, &retry_after_date[..], true, None),
        (529, &[("retry-after", "30")][..], true, Some(30)),
        (599, &[][..], true, None),
        (400, &[][..], false, None),
        (401, &[][..], false, None),
        (403, &[][..], false, None),
        (404, &[][..], false, None),
        (413, &[][..], false, None),
    ] {
        let body = r#"{"type":"error","error":{"type":"api_error","message":"Failed."}}"#;
        let error = call(status, headers, body).unwrap_err();
        assert!(
            matches!(error, Error::Status { status: actual, .. } if actual == status),
            "{status}: {error:?}"
        );
        assert_eq!(error.can_retry(), can_retry, "{status}");
        assert_eq!(error.retry_after(), retry_after, "{status}");
    }
}

#[test]
fn a_try_past_its_limit_is_a_timeout_that_can_try_again() {
    let (origin, release, server) = hold_once();
    let error = model(&origin, Duration::from_millis(200))
        .title("Fix the login page")
        .unwrap_err();
    release.send(()).unwrap();
    server.join().unwrap();
    assert!(matches!(error, Error::Timeout), "{error:?}");
    assert!(error.can_retry());
}

#[test]
fn a_refused_connection_can_try_again() {
    let origin = {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        format!("http://{}", listener.local_addr().unwrap())
    };
    let error = model(&origin, Duration::from_secs(20))
        .title("Fix the login page")
        .unwrap_err();
    assert!(matches!(error, Error::Connection(_)), "{error:?}");
    assert!(error.can_retry());
}
