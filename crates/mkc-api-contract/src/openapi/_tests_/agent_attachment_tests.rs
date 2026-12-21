//! Wire shapes, route policies and binary transport for message attachments.

#![allow(clippy::unwrap_used)]

use std::collections::BTreeSet;

use chrono::DateTime;
use mkc_domain::ids::UserId;
use mkc_domain::scopes::Scope;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::agent_sessions::attachments::{AgentAttachmentMediaType, AgentAttachmentView};
use crate::agent_sessions::event_views::{AgentSessionEvent, EventFields};
use crate::agent_sessions::input::{
    CreateAgentBranch, CreateAgentBranchSession, SendAgentSessionMessage,
};
use crate::agent_sessions::views::Actor;
use crate::error::ApiError;
use crate::operation::Operation;
use crate::test_support::response_validation::{document, validator_at};

const UPLOAD_PATH: &str = "/v1/projects/{projectId}/agent-attachments";

type ReadAttachments = fn(Value) -> serde_json::Result<Vec<Uuid>>;

fn message_requests() -> [(Value, ReadAttachments); 3] {
    [
        (
            json!({"startBranch": "main", "message": "Read this"}),
            |body| {
                serde_json::from_value::<CreateAgentBranch>(body).map(|request| request.attachments)
            },
        ),
        (json!({"message": "Read this"}), |body| {
            serde_json::from_value::<CreateAgentBranchSession>(body)
                .map(|request| request.attachments)
        }),
        (json!({"body": "Read this"}), |body| {
            serde_json::from_value::<SendAgentSessionMessage>(body)
                .map(|request| request.attachments)
        }),
    ]
}

#[test]
fn message_requests_default_to_an_empty_attachment_list() {
    for (mut body, read) in message_requests() {
        assert_eq!(
            read(body.clone()).map_err(|error| error.to_string()),
            Ok(vec![]),
            "{body}"
        );
        body["attachments"] = json!([
            "00000000-0000-0000-0000-000000000002",
            "00000000-0000-0000-0000-000000000001"
        ]);
        assert_eq!(
            read(body.clone()).map_err(|error| error.to_string()),
            Ok(vec![Uuid::from_u128(2), Uuid::from_u128(1)]),
            "{body}"
        );
    }
}

#[test]
fn message_requests_still_reject_unknown_fields() {
    for (mut body, read) in message_requests() {
        body["unexpected"] = json!(true);
        let error = read(body.clone()).err().map(|error| error.to_string());
        assert_eq!(
            error
                .as_deref()
                .and_then(|error| error.split_once(','))
                .map(|(reason, _)| reason),
            Some("unknown field `unexpected`"),
            "{body}"
        );
    }
}

fn message_event(attachments: Vec<AgentAttachmentView>) -> Value {
    serde_json::to_value(AgentSessionEvent(EventFields::Message {
        sequence: 1,
        created_at: DateTime::UNIX_EPOCH,
        actor: Actor {
            id: UserId(Uuid::nil()),
            name: "Jo".to_owned(),
        },
        message_id: Uuid::from_u128(3),
        body: "Read this".to_owned(),
        attachments,
    }))
    .unwrap()
}

#[test]
fn message_events_write_an_ordered_attachment_list_even_when_empty() {
    let validator = validator_at("/components/schemas/AgentSessionEvent");
    let empty = message_event(vec![]);
    assert_eq!(empty["attachments"], json!([]));
    assert!(validator.is_valid(&empty), "{empty}");

    let event = message_event(vec![
        AgentAttachmentView {
            attachment_id: Uuid::from_u128(2),
            name: "notes.txt".to_owned(),
            media_type: AgentAttachmentMediaType::PlainText,
            size_bytes: 13,
        },
        AgentAttachmentView {
            attachment_id: Uuid::from_u128(1),
            name: "screen.png".to_owned(),
            media_type: AgentAttachmentMediaType::Png,
            size_bytes: 2048,
        },
    ]);
    assert_eq!(
        event["attachments"],
        json!([
            {"attachmentId": "00000000-0000-0000-0000-000000000002", "name": "notes.txt", "mediaType": "text/plain; charset=utf-8", "sizeBytes": 13},
            {"attachmentId": "00000000-0000-0000-0000-000000000001", "name": "screen.png", "mediaType": "image/png", "sizeBytes": 2048}
        ])
    );
    assert!(validator.is_valid(&event), "{event}");
}

#[test]
fn attachment_upload_accepts_a_bounded_binary_body_in_every_deployment() {
    let upload = &document()["paths"][UPLOAD_PATH]["post"];
    let operation = Operation::parse(upload["operationId"].as_str().unwrap()).unwrap();
    assert!(operation.implemented());
    assert!(!operation.upload(), "upload uses agent credentials");
    assert_eq!(operation.optional_configuration(), None);
    assert_eq!(operation.body_limit(), 64_000_000);
    assert!(
        operation
            .require_scope([Scope::AgentsWrite].into_iter().collect())
            .is_ok()
    );
    assert!(matches!(
        operation.require_scope([Scope::AgentsRead].into_iter().collect()),
        Err(ApiError::ScopeMissing)
    ));

    assert_eq!(
        upload["security"],
        json!([{"session": []}, {"apiKey": []}, {"oauthAccessToken": []}])
    );
    assert_eq!(
        upload["requestBody"]["content"],
        json!({"application/octet-stream": {"schema": {"type": "string", "format": "binary"}}})
    );
    let name = upload["parameters"]
        .as_array()
        .unwrap()
        .iter()
        .find(|parameter| parameter["name"] == "X-Mokly-Attachment-Name")
        .unwrap();
    assert_eq!(name["in"], "header");
    assert_eq!(name["required"], false);
    assert_eq!(
        upload["responses"]["201"]["content"]["application/json"]["schema"]["$ref"],
        "#/components/schemas/AgentAttachment"
    );
    assert_eq!(
        upload["x-reasons"],
        json!([
            "csrf-rejected",
            "internal-error",
            "not-found",
            "payload-too-large",
            "permission-denied",
            "plan-required",
            "scope-missing",
            "session-expired",
            "unauthenticated",
            "upload-timeout",
            "upload-unavailable",
            "validation-failed"
        ])
    );
}

#[test]
fn attachment_upload_documents_a_message_for_each_refusal_without_publication_terms() {
    let upload = &document()["paths"][UPLOAD_PATH]["post"];
    let messages = upload["x-reason-messages"].as_object().unwrap();
    let reasons: BTreeSet<_> = upload["x-reasons"]
        .as_array()
        .unwrap()
        .iter()
        .map(|reason| reason.as_str().unwrap())
        .collect();
    assert_eq!(
        messages.keys().map(String::as_str).collect::<BTreeSet<_>>(),
        reasons
    );

    for (reason, message) in messages {
        let message = message.as_str().unwrap();
        let lower = message.to_ascii_lowercase();
        assert!(
            !["publish", "publication", "catalogue"]
                .iter()
                .any(|word| lower.contains(word)),
            "{reason}: {message}"
        );
    }
    assert_eq!(
        messages["payload-too-large"],
        "Choose a file of 64 MB or less."
    );
    assert_eq!(messages["upload-timeout"], "Try the upload again.");
    assert_eq!(
        messages["upload-unavailable"],
        "Try the upload again shortly."
    );
}

#[test]
fn attachment_read_documents_member_access_and_download_headers() {
    let read = &document()["paths"]["/v1/projects/{projectId}/agent-sessions/{sessionId}/attachments/{attachmentId}"]
        ["get"];
    let operation = Operation::parse(read["operationId"].as_str().unwrap()).unwrap();
    assert!(operation.implemented());
    assert!(!operation.anonymous_read());
    assert_eq!(operation.optional_configuration(), None);
    assert!(
        operation
            .require_scope([Scope::AgentsRead].into_iter().collect())
            .is_ok()
    );
    assert!(matches!(
        operation.require_scope([Scope::AgentsWrite].into_iter().collect()),
        Err(ApiError::ScopeMissing)
    ));

    let response = &read["responses"]["200"];
    let headers: BTreeSet<_> = response["headers"]
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    assert_eq!(
        headers,
        BTreeSet::from([
            "Content-Disposition",
            "Content-Security-Policy",
            "X-Content-Type-Options"
        ])
    );
    let content = response["content"].as_object().unwrap();
    let media_types: BTreeSet<_> = content.keys().map(String::as_str).collect();
    assert_eq!(
        media_types,
        BTreeSet::from([
            "application/octet-stream",
            "image/gif",
            "image/jpeg",
            "image/png",
            "image/webp",
            "text/plain; charset=utf-8"
        ])
    );
    for (media_type, body) in content {
        assert_eq!(
            body["schema"],
            json!({"type": "string", "format": "binary"}),
            "{media_type}"
        );
    }
    assert_eq!(
        read["x-reasons"],
        json!([
            "internal-error",
            "not-found",
            "payload-too-large",
            "scope-missing",
            "session-expired",
            "unauthenticated",
            "validation-failed"
        ])
    );
}
