//! Bounded list envelopes of the list operations.

use serde::Serialize;
use utoipa::ToSchema;

use crate::openapi::pages::page_items;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Page<T> {
    #[schema(schema_with = page_items::<T>)]
    pub items: Vec<T>,
    #[schema(required)]
    pub next_cursor: Option<String>,
}
