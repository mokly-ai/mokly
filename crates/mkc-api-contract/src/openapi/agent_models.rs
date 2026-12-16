//! The model list and the account favourites operations.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_models::favourites::AgentFavourites;
use crate::agent_models::views::AgentModelsView;

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(list_models, get_favourites, set_favourites))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/agent-models",
    operation_id = "listAgentModels",
    tag = "Account",
    summary = "Read the model list and the default choice of agent sessions.",
    description = "A deployment without a model list and a default choice answers `operation-unavailable`.",
    responses(
        (status = 200, description = "The model list in its order and the default choice.", body = AgentModelsView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_models() {}

#[utoipa::path(
    get,
    path = "/v1/account/agent-favourites",
    operation_id = "getAgentFavourites",
    tag = "Account",
    summary = "Read your agent favourites.",
    description = "The saved favourites in the order of the model menu, those whose model left the model list included. An account that never saved its favourites reads the starting favourites of the deployment.",
    responses(
        (status = 200, description = "The favourites.", body = AgentFavourites, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get_favourites() {}

#[utoipa::path(
    put,
    path = "/v1/account/agent-favourites",
    operation_id = "setAgentFavourites",
    tag = "Account",
    summary = "Replace your agent favourites.",
    params(Csrf, Origin),
    request_body(
        content = AgentFavourites,
        content_type = "application/json",
        description = "The whole list in the order of the model menu. An empty list is valid. The save does not check an entry against the model list. It keeps the first of the entries with the same model and effort, and then the first five."
    ),
    responses(
        (status = 200, description = "The saved favourites.", body = AgentFavourites, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn set_favourites() {}
