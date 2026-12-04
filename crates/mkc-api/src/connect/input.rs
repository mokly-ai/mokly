//! Strict JSON object shapes for the connect exchange and its contract.

use std::fmt;
use std::marker::PhantomData;
use std::result;

use serde::de::{MapAccess, Visitor, value::MapAccessDeserializer};
use serde::{Deserialize, Deserializer};
use utoipa::ToSchema;

use super::error::{Error, Result};
use super::grammar;

/// Code and checkout description sent by the machine.
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ConnectExchangeRequest)]
pub(crate) struct ExchangeRequest {
    /// One-use connect code.
    #[schema(min_length = 1, max_length = 256, pattern = "^[A-Za-z0-9_-]+$")]
    pub(super) code: String,
    /// Requested link protocol version. The exchange accepts version 1.
    #[schema(minimum = 0)]
    pub(super) link_version: u64,
    /// Exact SemVer of the CLI, at most 255 UTF-8 bytes.
    #[schema(
        min_length = 5,
        max_length = 255,
        pattern = r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$"
    )]
    pub(super) mokly_version: String,
    /// Operating system of the machine.
    pub(super) platform: Platform,
    /// Machine label, at most 100 UTF-8 bytes.
    #[schema(
        min_length = 1,
        max_length = 100,
        pattern = r"^[^\x00-\x1F\x7F-\x9F]+$"
    )]
    pub(super) machine_label: String,
    /// Checkout identity in lowercase hexadecimal.
    #[schema(min_length = 16, max_length = 16, pattern = "^[a-f0-9]{16}$")]
    pub(super) checkout_id: String,
    /// Identity of the checkout's remote repository.
    #[serde(deserialize_with = "object")]
    pub(super) repository: Repository,
    /// Portable path from the repository root, at most 1024 UTF-8 bytes and 64 segments.
    #[schema(
        min_length = 1,
        max_length = 1024,
        pattern = r"^(?!(?:[^/]*/)*\.{1,2}(?:/|$))[^/\\:\x00-\x1F\x7F-\x9F]+(?:/[^/\\:\x00-\x1F\x7F-\x9F]+){0,63}$"
    )]
    pub(super) config_path: String,
    /// Current branch, at most 255 UTF-8 bytes, or null for a detached checkout.
    #[serde(deserialize_with = "nullable_branch")]
    #[schema(
        required,
        min_length = 1,
        max_length = 255,
        pattern = r"^[^\x00-\x1F\x7F-\x9F]+$"
    )]
    pub(super) branch: Option<String>,
    /// Commit of HEAD in lowercase hexadecimal.
    #[schema(
        min_length = 40,
        max_length = 64,
        pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$"
    )]
    pub(super) head_sha: String,
}

/// Repository identity in the checkout's exchange body.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = ConnectRepository)]
pub(super) struct Repository {
    /// Lowercase host with no port.
    #[schema(
        min_length = 1,
        max_length = 253,
        pattern = r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
    )]
    pub(super) host: String,
    /// Owner or slash-separated group path.
    #[schema(
        min_length = 1,
        max_length = 255,
        pattern = r"^(?:(?!\.{1,2}(?:/|$))[A-Za-z0-9._-]+/)*(?!\.{1,2}$)[A-Za-z0-9._-]+$"
    )]
    pub(super) owner: String,
    /// Repository name.
    #[schema(
        min_length = 1,
        max_length = 255,
        pattern = r"^(?!\.{1,2}$)[A-Za-z0-9._-]+$"
    )]
    pub(super) name: String,
}

/// Operating system named by the connecting machine.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = ConnectPlatform)]
pub(super) enum Platform {
    /// Linux.
    Linux,
    /// macOS.
    Macos,
}

impl ExchangeRequest {
    pub(super) fn parse(body: &[u8]) -> Result<Self> {
        let mut decoder = serde_json::Deserializer::from_slice(body);
        let Ok(request) = object::<_, Self>(&mut decoder) else {
            return Err(Error::InvalidInput);
        };
        if decoder.end().is_err() || !request.valid() {
            return Err(Error::InvalidInput);
        }
        Ok(request)
    }

    fn valid(&self) -> bool {
        let repository = &self.repository;
        grammar::code(&self.code)
            && grammar::mokly_version(&self.mokly_version)
            && grammar::label(&self.machine_label, 100)
            && grammar::lower_hex(&self.checkout_id, 16)
            && grammar::repository(&repository.host, &repository.owner, &repository.name)
            && grammar::config_path(&self.config_path)
            && self
                .branch
                .as_deref()
                .is_none_or(|branch| grammar::label(branch, 255))
            && (grammar::lower_hex(&self.head_sha, 40) || grammar::lower_hex(&self.head_sha, 64))
    }
}

fn nullable_branch<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> result::Result<Option<String>, D::Error> {
    Option::deserialize(deserializer)
}

/// Ask for a map so Serde cannot decode a struct from a positional array.
fn object<'de, D, T>(deserializer: D) -> result::Result<T, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    deserializer.deserialize_map(Object(PhantomData))
}

struct Object<T>(PhantomData<T>);

impl<'de, T: Deserialize<'de>> Visitor<'de> for Object<T> {
    type Value = T;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a JSON object")
    }

    fn visit_map<A: MapAccess<'de>>(self, map: A) -> result::Result<T, A::Error> {
        T::deserialize(MapAccessDeserializer::new(map))
    }
}
