//! Validation for the bounded fields of presence messages.

use mkc_domain::entry_path::EntryPath;
use serde::de::Error;
use serde::{Deserialize, Deserializer};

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
    if (1..=255).contains(&branch.len()) && !branch.chars().any(char::is_control) {
        Ok(branch)
    } else {
        Err(D::Error::custom("invalid branch"))
    }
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

fn check_path<T: Error>(path: &EntryPath) -> Result<(), T> {
    if path.as_str().len() <= 256 {
        Ok(())
    } else {
        Err(T::custom("screen path is longer than 256 characters"))
    }
}

pub(super) fn screen_path<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<EntryPath, D::Error> {
    let path = EntryPath::deserialize(deserializer)?;
    check_path(&path)?;
    Ok(path)
}

pub(super) fn location_path<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<EntryPath>, D::Error> {
    let path = Option::<EntryPath>::deserialize(deserializer)?;
    if let Some(path) = &path {
        check_path(path)?;
    }
    Ok(path)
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
    if key.len() == 64
        && key
            .bytes()
            .all(|byte| byte.is_ascii_digit() || matches!(byte, b'a'..=b'f'))
    {
        Ok(Some(key))
    } else {
        Err(D::Error::custom("invalid instance key"))
    }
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
