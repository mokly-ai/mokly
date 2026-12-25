//! Strong SHA-256 entity tags and weak If-None-Match comparison.

use std::io::Read;

use axum::http::header::{CACHE_CONTROL, ETAG, IF_NONE_MATCH};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;
use sha2::{Digest, Sha256};
use xxhash_rust::xxh3::xxh3_128;

use crate::error::{InternalError, Result};
use crate::response;

/// Byte length and XXH3-128 digest for matching a resource's validator record.
#[derive(Eq, PartialEq)]
pub(crate) struct Fingerprint {
    pub(crate) length: u64,
    pub(crate) xxh3: u128,
}

impl Fingerprint {
    /// Identify the version of a buffered resource.
    pub(crate) fn of_bytes(bytes: &[u8]) -> Self {
        Self {
            length: bytes.len() as u64,
            xxh3: xxh3_128(bytes),
        }
    }
}

/// Hash a buffered resource once for its immutable version.
pub(crate) fn bytes(bytes: &[u8]) -> Result<HeaderValue> {
    hash(&Sha256::digest(bytes))
}

/// Hash a captured file with a bounded buffer.
pub(crate) fn reader(reader: &mut dyn Read) -> Result<HeaderValue> {
    let mut buffer = vec![0; 64 * 1024];
    let mut hash = Sha256::new();
    loop {
        match reader.read(&mut buffer) {
            Ok(0) => return self::hash(&hash.finalize()),
            Ok(length) => hash.update(&buffer[..length]),
            Err(source) => return Err(InternalError::Io { source }.into()),
        }
    }
}

/// Format the binary SHA-256 result as a strong entity tag.
pub(crate) fn hash(hash: &[u8]) -> Result<HeaderValue> {
    let hash: String = hash.iter().map(|byte| format!("{byte:02x}")).collect();
    recorded_digest(&hash)
}

/// Format the graph's recorded lowercase SHA-256 digest without hashing the file again.
pub(crate) fn recorded_digest(digest: &str) -> Result<HeaderValue> {
    match HeaderValue::try_from(format!("\"{digest}\"")) {
        Ok(value) => Ok(value),
        Err(source) => Err(InternalError::EntityTag { source }.into()),
    }
}

/// The media type of the resource that a 304 answers for.
///
/// A 304 carries no `Content-Type`, so this response extension names the type for the
/// headers that depend on it.
#[derive(Clone)]
pub(crate) struct UnchangedMediaType(pub(crate) String);

/// Return 304 for a matching validator. A 200 and a 304 share their cache headers.
pub(crate) fn deliver(
    headers: &HeaderMap,
    tag: HeaderValue,
    content_type: &str,
    body: impl FnOnce() -> Response,
) -> Response {
    if matches_tag(headers, &tag) {
        return unchanged(tag, content_type);
    }
    let mut response = body();
    set_cache_headers(&mut response, tag);
    response
}

/// Answer 304 for the stored copy of a resource with this validator and media type.
pub(crate) fn unchanged(tag: HeaderValue, content_type: &str) -> Response {
    let mut response = response::empty(StatusCode::NOT_MODIFIED);
    set_cache_headers(&mut response, tag);
    response
        .extensions_mut()
        .insert(UnchangedMediaType(content_type.into()));
    response
}

/// Add the strong validator and revalidation policy to either status.
fn set_cache_headers(response: &mut Response, tag: HeaderValue) {
    response.headers_mut().insert(ETAG, tag);
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
}

/// Check the client's validators using weak comparison for GET and HEAD.
pub(crate) fn matches_tag(headers: &HeaderMap, tag: &HeaderValue) -> bool {
    headers.get_all(IF_NONE_MATCH).iter().any(|value| {
        let field = value.as_bytes().trim_ascii();
        let mut quoted = false;
        field == b"*"
            || field
                .split(|&byte| {
                    if byte == b'"' {
                        quoted = !quoted;
                    }
                    byte == b',' && !quoted
                })
                .any(|item| {
                    let item = item.trim_ascii();
                    item.strip_prefix(b"W/").unwrap_or(item) == tag.as_bytes()
                })
    })
}
