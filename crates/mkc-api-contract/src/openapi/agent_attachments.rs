//! Contracts for uploading an agent attachment and reading it from a session.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use std::collections::BTreeMap;
use std::io::Error;

use mkc_domain::values::Plan;
use utoipa::OpenApi;

use crate::agent_sessions::attachments::AgentAttachmentView;
use crate::error::ApiError;
use crate::error_data::PlanRequired;
use crate::operation::Operation;
use crate::upload_error::UploadError;

use super::bodies::BinaryBody;
use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(upload, get))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-attachments",
    operation_id = "uploadAgentAttachment",
    tag = "Workspace",
    summary = "Upload one attachment for a message in a project.",
    description = "A project member or admin can upload any file, including an empty file. The file can hold up to 64,000,000 bytes. A private project on Free receives `plan-required`.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("X-Mokly-Attachment-Name" = Option<String>, Header, nullable = false,
            description = "File name in percent-encoded UTF-8. A missing or unusable name becomes attachment."),
        Csrf, Origin,
    ),
    request_body(content = inline(BinaryBody), content_type = "application/octet-stream"),
    responses(
        (status = 201, description = "Metadata of the new attachment.", body = AgentAttachmentView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::PLAN_REQUIRED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::UPLOAD_TIMEOUT,
        reasons::UPLOAD_UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])), ("x-reason-messages" = json!(upload_reason_messages())))
)]
fn upload() {}

fn upload_reason_messages() -> BTreeMap<String, String> {
    [
        ApiError::CsrfRejected,
        ApiError::internal(Error::other("attachment storage failed")),
        ApiError::NotFound,
        ApiError::PayloadTooLarge,
        ApiError::PermissionDenied,
        ApiError::PlanRequired(PlanRequired {
            required_plan: Plan::Team,
            feature: "private-projects".to_owned(),
        }),
        ApiError::ScopeMissing,
        ApiError::SessionExpired,
        ApiError::Unauthenticated,
        ApiError::Upload(UploadError::Timeout),
        ApiError::Upload(UploadError::Unavailable),
        ApiError::ValidationFailed,
    ]
    .into_iter()
    .map(|error| {
        let error = Operation::UploadAgentAttachment.rpc_error(error);
        (error.reason().to_owned(), error.message().to_owned())
    })
    .collect()
}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/attachments/{attachmentId}",
    operation_id = "getAgentSessionAttachment",
    tag = "Workspace",
    summary = "Read the bytes of an attachment of an agent session.",
    description = "Any reader of the session can read attachments named by its messages. Other attachment IDs receive `not-found`.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        ("attachmentId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "Raw file bytes. Content-Type is the recorded media type.",
            content(
                (inline(BinaryBody) = "application/octet-stream"),
                (inline(BinaryBody) = "image/gif"),
                (inline(BinaryBody) = "image/jpeg"),
                (inline(BinaryBody) = "image/png"),
                (inline(BinaryBody) = "image/webp"),
                (inline(BinaryBody) = "text/plain; charset=utf-8"),
            ),
            headers(
                ("Content-Disposition" = String, description = "The attachment disposition with the file name."),
                ("Content-Security-Policy" = String, description = "sandbox"),
                ("X-Content-Type-Options" = String, description = "nosniff"),
            ),
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get() {}
