//! Strict portable URL decoding for authored references inside the static namespace.

use std::fmt;
use std::result;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::routes;
use percent_encoding::percent_decode_str;
use thiserror::Error;

/// A local URL cannot grant access outside the static namespace.
#[derive(Clone, Copy, Debug, Error)]
pub enum UrlError {
    /// Controls or whitespace around a URL.
    Characters,
    /// An incomplete percent-encoded byte.
    Encoding,
    /// Invalid UTF-8 after percent decoding.
    Utf8,
    /// A separator or unsafe character appeared inside a decoded segment.
    Separator,
    /// The relative reference escaped confinement.
    Escape,
}

impl UrlError {
    /// User-facing detail without the internal crate prefix, as one of
    /// Mokly's sentences.
    pub fn reason(self) -> Fixed {
        match self {
            Self::Characters => fixed!("unsafe URL characters"),
            Self::Encoding => fixed!("malformed URL encoding"),
            Self::Utf8 => fixed!("malformed UTF-8 URL"),
            Self::Separator => fixed!("encoded separator or unsafe path"),
            Self::Escape => fixed!("unsafe or escaping URL"),
        }
    }
}

/// Writes the crate tag and [`UrlError::reason`], so each sentence has one
/// copy.
impl fmt::Display for UrlError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "[mokly-graph/url] {}", self.reason())
    }
}

/// Decode a portable local reference and resolve it in the static namespace.
pub fn local_target(source: &str, reference: &str) -> result::Result<Option<String>, UrlError> {
    match artifact_target(source, reference)? {
        Some(target) if !target.starts_with("static/") => Err(UrlError::Escape),
        target => Ok(target),
    }
}

/// Decode a portable local reference and resolve it from the artifact root, in any
/// namespace. External, data, fragment-only, and empty references have no target,
/// and a root-absolute reference or one that leaves the artifact root escapes.
pub(crate) fn artifact_target(
    source: &str,
    reference: &str,
) -> result::Result<Option<String>, UrlError> {
    if reference.starts_with('#') || reference.is_empty() {
        return Ok(None);
    }
    let lower = reference.to_ascii_lowercase();
    if ["http:", "https:", "data:", "mailto:", "tel:"]
        .iter()
        .any(|prefix| lower.starts_with(prefix))
        || reference.starts_with("//")
    {
        return Ok(None);
    }
    let path = reference.split(['?', '#']).next().unwrap_or(reference);
    let decoded = decode_path(path)?;
    let target = routes::resolve(source, &decoded).ok_or(UrlError::Escape)?;
    Ok(Some(target))
}

/// Decode each path segment once and reject encoded separators and malformed bytes.
pub fn decode_path(path: &str) -> result::Result<String, UrlError> {
    if path.trim() != path || path.chars().any(char::is_control) {
        return Err(UrlError::Characters);
    }
    for (index, byte) in path.bytes().enumerate() {
        if byte == b'%'
            && (!path
                .as_bytes()
                .get(index + 1)
                .is_some_and(u8::is_ascii_hexdigit)
                || !path
                    .as_bytes()
                    .get(index + 2)
                    .is_some_and(u8::is_ascii_hexdigit))
        {
            return Err(UrlError::Encoding);
        }
    }
    let mut decoded = Vec::new();
    for part in path.split('/') {
        let part = match percent_decode_str(part).decode_utf8() {
            Ok(part) => part,
            Err(_) => return Err(UrlError::Utf8),
        };
        if part.contains(['/', '\\', ':', '\0']) {
            return Err(UrlError::Separator);
        }
        decoded.push(part.into_owned());
    }
    Ok(decoded.join("/"))
}

/// Decode an HTML fragment once without treating it as a path segment.
pub fn decode_fragment(fragment: &str) -> result::Result<String, UrlError> {
    for (index, byte) in fragment.bytes().enumerate() {
        if byte == b'%'
            && (!fragment
                .as_bytes()
                .get(index + 1)
                .is_some_and(u8::is_ascii_hexdigit)
                || !fragment
                    .as_bytes()
                    .get(index + 2)
                    .is_some_and(u8::is_ascii_hexdigit))
        {
            return Err(UrlError::Encoding);
        }
    }
    match percent_decode_str(fragment).decode_utf8() {
        Ok(value) => Ok(value.into_owned()),
        Err(_) => Err(UrlError::Utf8),
    }
}
