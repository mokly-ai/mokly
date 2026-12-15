//! Publish-target lookup operation contract.

use utoipa::OpenApi;

use crate::views::publish_targets::PublishTargets;

use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(list_publish_targets))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/publish-targets",
    operation_id = "listPublishTargets",
    tag = "Workspace",
    summary = "Find projects that accept uploads for this repository and config path.",
    params(
        ("repository" = String, Query, description = "Repository identity as host/owner/name."),
        ("configPath" = String, Query, description = "Repository-relative Mokly config path."),
    ),
    responses(
        (status = 200, description = "Matching publish targets.", body = PublishTargets),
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
#[expect(dead_code, reason = "The dispatcher executes this contract operation.")]
fn list_publish_targets() {}
