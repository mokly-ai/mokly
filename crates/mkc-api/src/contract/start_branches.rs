//! The contract of the Start from list of a new agent branch.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::start_branches::StartBranchView;
use crate::payload::Page;

use super::parameters::{Cursor, Limit};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(list))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/start-branches",
    operation_id = "listStartBranches",
    tag = "Workspace",
    summary = "List the branches from which a member starts an agent branch: the default branch first, then newest commit first.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("search" = Option<String>, Query, nullable = false, min_length = 1, max_length = 2048, description = "Keep the names that contain this text, ignoring case. The branch whose name is exactly this text, case included, comes directly after the default branch. At most 2048 UTF-8 bytes after one URL decode, with no control characters."),
        Cursor, Limit,
    ),
    responses(
        (status = 200, description = "Start branch page.", body = Page<StartBranchView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list() {}
