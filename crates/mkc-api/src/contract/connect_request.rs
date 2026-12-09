//! Schema of the connect exchange body, which the parser of `mokly-link` reads.

#![expect(
    dead_code,
    reason = "The parser of mokly-link reads the exchange body that these types describe."
)]

use utoipa::ToSchema;
use utoipa::openapi::schema::{Object, ObjectBuilder, Type};

/// Code and checkout description sent by the machine.
///
/// This schema describes a version 1 body only. `linkVersion` can be any positive integer.
/// A body of another version gets 426 `connect-unsupported-version` after the rate limit
/// admits it, whatever its other fields.
#[derive(ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ConnectExchangeRequest)]
pub(super) struct ExchangeRequest {
    /// One-use connect code.
    #[schema(min_length = 1, max_length = 256, pattern = "^[A-Za-z0-9_-]+$")]
    code: String,
    /// Requested link protocol version. The exchange accepts version 1.
    #[schema(schema_with = link_version)]
    link_version: u64,
    /// Exact SemVer of the CLI, at most 255 UTF-8 bytes.
    #[schema(
        min_length = 5,
        max_length = 255,
        pattern = r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$"
    )]
    mokly_version: String,
    /// Operating system of the machine.
    platform: Platform,
    /// Machine label, at most 100 UTF-8 bytes.
    #[schema(
        min_length = 1,
        max_length = 100,
        pattern = r"^[^\x00-\x1F\x7F-\x9F]+$"
    )]
    machine_label: String,
    /// Checkout identity in lowercase hexadecimal.
    #[schema(min_length = 16, max_length = 16, pattern = "^[a-f0-9]{16}$")]
    checkout_id: String,
    /// Identity of the checkout's remote repository.
    repository: Repository,
    /// Portable path from the repository root, at most 1024 UTF-8 bytes.
    #[schema(
        min_length = 1,
        max_length = 1024,
        pattern = r"^(?!(?:[^/]*/)*\.{1,2}(?:/|$))[^/\\:\x00-\x1F\x7F-\x9F]+(?:/[^/\\:\x00-\x1F\x7F-\x9F]+)*$"
    )]
    config_path: String,
    /// Current branch, at most 255 UTF-8 bytes, or null for a detached checkout.
    #[schema(
        required,
        min_length = 1,
        max_length = 255,
        pattern = r"^[^\x00-\x1F\x7F-\x9F]+$"
    )]
    branch: Option<String>,
    /// Commit of HEAD in lowercase hexadecimal.
    #[schema(
        min_length = 40,
        max_length = 64,
        pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$"
    )]
    head_sha: String,
}

/// Any positive integer, with no size limit: the parser reads the digits of the JSON number.
fn link_version() -> Object {
    ObjectBuilder::new()
        .schema_type(Type::Integer)
        .minimum(Some(1))
        .description(Some(
            "Requested link protocol version. The exchange accepts version 1.",
        ))
        .build()
}

/// Repository identity in the checkout's exchange body.
#[derive(ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = ConnectRepository)]
struct Repository {
    /// Lowercase host with no port.
    #[schema(
        min_length = 1,
        max_length = 253,
        pattern = r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
    )]
    host: String,
    /// Owner or slash-separated group path.
    #[schema(
        min_length = 1,
        max_length = 255,
        pattern = r"^(?:(?!\.{1,2}(?:/|$))[A-Za-z0-9._-]+/)*(?!\.{1,2}$)[A-Za-z0-9._-]+$"
    )]
    owner: String,
    /// Repository name.
    #[schema(
        min_length = 1,
        max_length = 255,
        pattern = r"^(?!\.{1,2}$)[A-Za-z0-9._-]+$"
    )]
    name: String,
}

/// Operating system named by the connecting machine.
#[derive(ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = ConnectPlatform)]
enum Platform {
    /// Linux.
    Linux,
    /// macOS.
    Macos,
}
