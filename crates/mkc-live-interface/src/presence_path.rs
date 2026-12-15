//! Entry paths at the shorter presence wire limit.

use mkc_domain::entry_path::EntryPath;
use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize};
#[cfg(feature = "openapi")]
use utoipa::openapi::schema::{AllOfBuilder, ObjectBuilder, Type};
#[cfg(feature = "openapi")]
use utoipa::openapi::{Ref, RefOr, Schema};
#[cfg(feature = "openapi")]
use utoipa::{PartialSchema, ToSchema};

const MAX_PRESENCE_PATH_LENGTH: usize = 256;

/// An entry path that fits a presence event.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(transparent)]
pub struct PresencePath(EntryPath);

impl<'de> Deserialize<'de> for PresencePath {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let path = EntryPath::deserialize(deserializer)?;
        if path.as_str().len() > MAX_PRESENCE_PATH_LENGTH {
            return Err(D::Error::custom(
                "screen path is longer than 256 characters",
            ));
        }
        Ok(Self(path))
    }
}

#[cfg(feature = "openapi")]
impl PartialSchema for PresencePath {
    fn schema() -> RefOr<Schema> {
        AllOfBuilder::new()
            .item(Ref::from_schema_name(EntryPath::name()))
            .item(
                ObjectBuilder::new()
                    .schema_type(Type::String)
                    .max_length(Some(MAX_PRESENCE_PATH_LENGTH)),
            )
            .into()
    }
}

#[cfg(feature = "openapi")]
impl ToSchema for PresencePath {
    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        schemas.push((EntryPath::name().into_owned(), EntryPath::schema()));
        EntryPath::schemas(schemas);
    }
}
