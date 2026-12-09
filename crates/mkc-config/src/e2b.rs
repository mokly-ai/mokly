//! Rules that the two E2B groups, builds and branch sandboxes, share: the one API key and the
//! forms of their settings.

use crate::settings::{Error, Result};

/// The environment key of the E2B API key that both groups share.
pub(crate) const E2B_API_KEY: &str = "MKC_E2B_API_KEY";

/// The shared key of a group that its own settings turn on: nonempty and without surrounding
/// whitespace.
pub(crate) fn required_api_key(value: Option<&str>) -> Result<String> {
    match value {
        Some(value) if !value.is_empty() && value.trim() == value => Ok(value.to_owned()),
        _ => Err(Error::Invalid(E2B_API_KEY)),
    }
}

/// Refuse a key that no group uses, with the error of a builds group that holds only the key:
/// an invalid key names itself, and a valid key names the missing build template.
pub(crate) fn refuse_unused_api_key(value: Option<&str>) -> Result<()> {
    if value.is_none() {
        return Ok(());
    }
    required_api_key(value)?;
    Err(Error::Invalid("MKC_E2B_BUILD_TEMPLATE"))
}

/// Whether `value` is a deployment ID: 1 to 63 lowercase letters, digits and hyphens.
pub(crate) fn valid_deployment_id(value: &str) -> bool {
    (1..=63).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
}

/// Whether `value` names one template build as `TEMPLATE_ID:BUILD_ID`: an ASCII alphanumeric
/// template ID and a hyphenated lowercase UUID. A bare template ID or a tag can name another
/// build later.
pub(crate) fn valid_build_reference(value: &str) -> bool {
    let Some((template_id, build_id)) = value.split_once(':') else {
        return false;
    };
    let groups: Vec<&str> = build_id.split('-').collect();
    !template_id.is_empty()
        && template_id.bytes().all(|byte| byte.is_ascii_alphanumeric())
        && groups.len() == 5
        && groups.iter().zip([8, 4, 4, 4, 12]).all(|(group, length)| {
            group.len() == length
                && group
                    .bytes()
                    .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
        })
}

#[cfg(test)]
#[path = "_tests_/e2b_tests.rs"]
mod tests;
