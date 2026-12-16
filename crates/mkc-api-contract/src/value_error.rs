//! Refused domain values answer with the validation reason.

use mkc_domain::values;

use crate::error::ApiError;

impl From<values::Error> for ApiError {
    fn from(value: values::Error) -> Self {
        match value {
            values::Error::Role
            | values::Error::Visibility
            | values::Error::Plan
            | values::Error::SeatKind
            | values::Error::AgentModelId
            | values::Error::AgentEffort => Self::ValidationFailed,
        }
    }
}
