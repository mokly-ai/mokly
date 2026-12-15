//! Value parsers for command-line arguments.

use mokly_model::host_origin::{HostOrigin, HostOriginError};
use mokly_publish::redaction::Secret;
use mokly_server::host_origin::{HostHeaders, HostHeadersError};

/// Parse a required non-empty string.
pub(crate) fn nonempty(value: &str) -> std::result::Result<String, String> {
    if value.is_empty() {
        Err("value must not be empty".into())
    } else {
        Ok(value.into())
    }
}

pub(super) fn secret(value: &str) -> std::result::Result<Secret, String> {
    if value.is_empty() {
        Err("value must not be empty".into())
    } else {
        Ok(Secret::new(value))
    }
}

pub(super) fn positive(value: &str) -> std::result::Result<usize, String> {
    match value.parse::<usize>() {
        Ok(value) if value > 0 => Ok(value),
        _ => Err("sidecar count must be a positive integer".into()),
    }
}

pub(super) fn host_origin(value: &str) -> std::result::Result<HostHeaders, String> {
    let invalid =
        "host origin must have the form scheme://host[:port] and must not be a file: origin";
    let origin = match value.parse::<HostOrigin>() {
        Ok(origin) => origin,
        Err(HostOriginError::Invalid) => return Err(invalid.into()),
        Err(HostOriginError::Wildcard) => {
            return Err("host origin must not have * in its host".into());
        }
        Err(HostOriginError::Separator) => {
            return Err("host origin must not have ; or , in its host".into());
        }
    };
    match HostHeaders::new(&origin) {
        Ok(headers) => Ok(headers),
        Err(HostHeadersError::HeaderValue) => Err(invalid.into()),
    }
}
