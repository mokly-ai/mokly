//! Reusable HTTP response components for the operation contracts.

use utoipa::ToResponse;

use super::error::Error;

/// Standard failure response whose body uses the shared error envelope.
#[derive(ToResponse)]
#[response(
    description = "The rpc-error envelope. Some reasons carry their own HTTP status in place of the status of their code. See the HTTP column of the REST reason catalogue in docs/protocol/cloud/rest-api.md."
)]
pub(super) struct ErrorResponse(Error);
