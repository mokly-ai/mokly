//! Strict build reference bodies and monotonic log windows.

use serde::Deserialize;
use serde_json::json;
use utoipa::openapi::schema::{Object, ObjectBuilder, Type};
use utoipa::{IntoParams, ToSchema};

use crate::error::{ApiError, Result};

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(untagged)]
#[schema(as = RequestBuild)]
pub enum Reference {
    Branch(#[schema(inline)] Branch),
    PullRequest(#[schema(inline)] PullRequest),
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct Branch {
    /// Nonempty branch name with no control characters and at most 255 UTF-8 bytes.
    #[schema(min_length = 1, max_length = 255)]
    pub branch: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PullRequest {
    #[schema(minimum = 1)]
    pub pull_request: i64,
}

impl Reference {
    /// Refuse a branch that is empty, longer than 255 bytes or holds a control character, and
    /// a pull request number below one.
    pub fn validate(&self) -> Result<()> {
        let valid = match self {
            Self::Branch(value) => {
                !value.branch.is_empty()
                    && value.branch.len() <= 255
                    && !value.branch.chars().any(char::is_control)
            }
            Self::PullRequest(value) => value.pull_request > 0,
        };
        if !valid {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct LogQuery {
    #[param(required = false, schema_with = log_after)]
    pub after: i64,
    #[param(required = false, schema_with = log_limit)]
    pub limit: i64,
}

fn log_after() -> Object {
    ObjectBuilder::new()
        .schema_type(Type::Integer)
        .minimum(Some(0.0))
        .default(Some(json!(0)))
        .build()
}

fn log_limit() -> Object {
    ObjectBuilder::new()
        .schema_type(Type::Integer)
        .minimum(Some(1.0))
        .maximum(Some(100.0))
        .default(Some(json!(100)))
        .build()
}
