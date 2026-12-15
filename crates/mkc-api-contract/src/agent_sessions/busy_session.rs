//! The session in a sandbox-limit response.

use serde::{Deserialize, Serialize};
use utoipa::openapi::schema::Type;
use utoipa::openapi::{Object, RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};

use super::views::AgentSessionView;

/// A busy branch's session, whose credits field is always null.
#[derive(Debug, Deserialize, Serialize)]
#[serde(transparent)]
pub struct BusyAgentSession(pub AgentSessionView<()>);

impl PartialSchema for BusyAgentSession {
    fn schema() -> RefOr<Schema> {
        let mut session = <AgentSessionView>::schema();
        if let RefOr::T(Schema::Object(object)) = &mut session {
            object
                .properties
                .insert("credits".into(), Object::with_type(Type::Null).into());
        }
        session
    }
}

impl ToSchema for BusyAgentSession {
    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        <AgentSessionView>::schemas(schemas);
    }
}
