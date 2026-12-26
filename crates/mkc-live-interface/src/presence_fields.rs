//! Validation for the bounded fields of presence messages.

use serde::de::Error;
use serde::{Deserialize, Deserializer};
#[cfg(feature = "openapi")]
use utoipa::openapi::{
    RefOr, Schema,
    schema::{ObjectBuilder, Type},
};

const MAX_BRANCH_BYTES: usize = 255;

pub(super) fn required_option<'de, D, T>(deserializer: D) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::deserialize(deserializer)
}

pub(super) fn present_option<'de, D, T>(deserializer: D) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    T::deserialize(deserializer).map(Some)
}

pub(super) fn branch<'de, D: Deserializer<'de>>(deserializer: D) -> Result<String, D::Error> {
    let branch = String::deserialize(deserializer)?;
    if (1..=MAX_BRANCH_BYTES).contains(&branch.len()) && !branch.chars().any(char::is_control) {
        Ok(branch)
    } else {
        Err(D::Error::custom("invalid branch"))
    }
}

#[cfg(feature = "openapi")]
pub(super) fn branch_schema() -> RefOr<Schema> {
    ObjectBuilder::new()
        .schema_type(Type::String)
        .description(Some(
            "The branch shown in the reader's bar, in 1 to 255 UTF-8 bytes without control characters.",
        ))
        .min_length(Some(1))
        .max_length(Some(MAX_BRANCH_BYTES))
        .pattern(Some(r"^[^\x00-\x1f\x7f-\x9f]+(?![\s\S])"))
        .into()
}

pub(super) fn commit<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    let sha = Option::<String>::deserialize(deserializer)?;
    if let Some(value) = &sha
        && !(matches!(value.len(), 40 | 64) && lowercase_hex(value))
    {
        return Err(D::Error::custom("invalid commit"));
    }
    Ok(sha)
}

pub(super) fn pull_request<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<u64>, D::Error> {
    let number = Option::deserialize(deserializer)?;
    if number == Some(0) {
        return Err(D::Error::custom("pull request must be positive"));
    }
    Ok(number)
}

pub(super) fn step_index<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<u32>, D::Error> {
    let index = u32::deserialize(deserializer)?;
    if index <= 1_000_000 {
        Ok(Some(index))
    } else {
        Err(D::Error::custom("step index is above 1000000"))
    }
}

pub(super) fn instance_key<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    let key = String::deserialize(deserializer)?;
    if key.len() == 64 && lowercase_hex(&key) {
        Ok(Some(key))
    } else {
        Err(D::Error::custom("invalid instance key"))
    }
}

fn lowercase_hex(value: &str) -> bool {
    value
        .bytes()
        .all(|byte| byte.is_ascii_digit() || matches!(byte, b'a'..=b'f'))
}

pub(super) fn coordinate<'de, D: Deserializer<'de>>(deserializer: D) -> Result<f64, D::Error> {
    let point = f64::deserialize(deserializer)?;
    if (-1_000_000.0..=1_000_000.0).contains(&point) {
        Ok(point)
    } else {
        Err(D::Error::custom("coordinate is outside the frame limits"))
    }
}

pub(super) fn zoom<'de, D: Deserializer<'de>>(deserializer: D) -> Result<f64, D::Error> {
    let zoom = f64::deserialize(deserializer)?;
    if (0.08..=4.0).contains(&zoom) {
        Ok(zoom)
    } else {
        Err(D::Error::custom("zoom is outside the canvas limits"))
    }
}
