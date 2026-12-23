//! The wire shape, the policy and the wording of the feedback route.

#![allow(clippy::unwrap_used)]

use mkc_domain::scopes::Scope;
use serde_json::json;

use crate::error::ApiError;
use crate::feedback::{ATTACHMENTS, PAGE_CHARACTERS, SendFeedback};
use crate::operation::Operation;
use crate::test_support::response_validation::document;

#[test]
fn feedback_reads_its_files_in_order_and_defaults_to_none() {
    let sent: SendFeedback = serde_json::from_value(json!({
        "message": "The list jumps",
        "page": "/acme/web/main?panel=switcher",
        "attachments": [
            {"name": "b.png", "content": "AQ=="},
            {"name": "a.txt", "content": "Ag=="}
        ]
    }))
    .unwrap();
    let names: Vec<_> = sent
        .attachments
        .iter()
        .map(|file| file.name.as_str())
        .collect();
    assert_eq!(names, ["b.png", "a.txt"]);

    let plain: SendFeedback =
        serde_json::from_value(json!({"message": "Hello", "page": "/"})).unwrap();
    assert!(plain.attachments.is_empty());
}

#[test]
fn feedback_holds_no_more_files_than_its_limit() {
    let read = |count: usize| {
        serde_json::from_value::<SendFeedback>(json!({
            "message": "Hello",
            "page": "/",
            "attachments": vec![json!({"name": "a.txt", "content": "AQ=="}); count]
        }))
    };
    assert_eq!(read(ATTACHMENTS).unwrap().attachments.len(), ATTACHMENTS);
    assert!(read(ATTACHMENTS + 1).is_err());
}

#[test]
fn debug_output_holds_no_words_page_or_file_of_the_reader() {
    let sent: SendFeedback = serde_json::from_value(json!({
        "message": "secret-message",
        "page": "/secret-page",
        "attachments": [{"name": "secret-name.txt", "content": "c2VjcmV0"}]
    }))
    .unwrap();
    assert_eq!(format!("{sent:?}"), "SendFeedback { attachments: 1, .. }");
    assert_eq!(
        format!("{:?}", sent.attachments),
        "[FeedbackAttachment { .. }]"
    );
}

#[test]
fn the_document_states_the_limits_that_the_server_enforces() {
    let schema = &document()["components"]["schemas"]["SendFeedback"]["properties"];
    assert_eq!(schema["page"]["maxLength"], json!(PAGE_CHARACTERS));
    assert_eq!(schema["attachments"]["maxItems"], json!(ATTACHMENTS));
}

#[test]
fn feedback_needs_a_write_scope_in_every_deployment_and_has_room_for_its_files() {
    let send = &document()["paths"]["/v1/feedback"]["post"];
    let operation = Operation::parse(send["operationId"].as_str().unwrap()).unwrap();
    assert!(operation.implemented());
    assert_eq!(operation.optional_configuration(), None);
    assert_eq!(operation.body_limit(), 10_000_000);
    assert!(!operation.writes_workspace());
    assert!(
        operation
            .require_scope([Scope::AccountWrite].into_iter().collect())
            .is_ok()
    );
    assert!(matches!(
        operation.require_scope([Scope::AccountRead].into_iter().collect()),
        Err(ApiError::ScopeMissing)
    ));
    assert_eq!(
        send["responses"]["429"]["headers"]["Retry-After"]["schema"]["minimum"],
        json!(1)
    );
}

#[test]
fn feedback_refusals_use_the_words_of_feedback() {
    for (error, reason, message) in [
        (
            ApiError::RateLimited(60),
            "rate-limited",
            "Wait before sending more feedback.",
        ),
        (
            ApiError::PayloadTooLarge,
            "payload-too-large",
            "Attach files of 7 MB or less in total.",
        ),
        (
            ApiError::ValidationFailed,
            "validation-failed",
            "Check the details and try again.",
        ),
    ] {
        let wire = Operation::SendFeedback.rpc_error(error);
        assert_eq!((wire.reason(), wire.message()), (reason, message));
    }
}
