//! Version dispatch and validation for a machine's exchange request.

use std::fmt;

use mokly_model::output::repository::Repository;
use mokly_model::output::validation::{hexadecimal, portable_path, text};
use serde::Serialize;
use thiserror::Error;

use crate::limits::LINK_VERSION;
use crate::wire::fields::{FieldError, Fields, Scalar};
use crate::wire::{Branch, CliVersion};

use super::ConnectCode;

const FIELDS: &[&str] = &[
    "code",
    "linkVersion",
    "moklyVersion",
    "platform",
    "machineLabel",
    "checkoutId",
    "repository",
    "configPath",
    "branch",
    "headSha",
];

/// A machine platform named by the exchange protocol.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    /// Linux.
    Linux,
    /// macOS.
    Macos,
}

/// The version 1 exchange request from a machine.
#[derive(Clone, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExchangeRequest {
    /// The one-use code.
    pub code: ConnectCode,
    /// The link protocol version.
    pub link_version: u32,
    /// The exact SemVer of the command.
    pub mokly_version: CliVersion,
    /// The machine platform.
    pub platform: Platform,
    /// The label that identifies the machine to readers.
    pub machine_label: String,
    /// The identity of this checkout on the machine.
    pub checkout_id: String,
    /// The repository identity of the checkout.
    pub repository: Repository,
    /// The root-relative path of the configuration.
    pub config_path: String,
    /// The current branch, absent when detached or outside the wire grammar.
    pub branch: Option<Branch>,
    /// The checked-out Git object ID.
    pub head_sha: String,
}

/// Why an exchange request cannot be used.
#[derive(Debug, Error, Eq, PartialEq)]
pub enum RequestError {
    /// The body is not a JSON object.
    #[error("[mokly-link/exchange] expected a JSON request object")]
    InvalidJson,
    /// The protocol version is a positive integer that this host does not support.
    #[error("[mokly-link/exchange] unsupported linkVersion")]
    UnsupportedVersion,
    /// A required key was absent.
    #[error("[mokly-link/exchange] missing field {field}")]
    MissingField {
        /// The name of the required field.
        field: &'static str,
    },
    /// A key does not belong to this version.
    #[error("[mokly-link/exchange] unknown request field")]
    UnknownField {
        /// The unrecognized key from the request.
        field: String,
    },
    /// A key appeared more than once.
    #[error("[mokly-link/exchange] duplicate field {field}")]
    DuplicateField {
        /// The name of the repeated field.
        field: &'static str,
    },
    /// The field type or value is invalid.
    #[error("[mokly-link/exchange] invalid field {field}")]
    InvalidField {
        /// The name of the invalid field.
        field: &'static str,
    },
}

impl fmt::Debug for ExchangeRequest {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ExchangeRequest")
            .field("code", &self.code)
            .finish_non_exhaustive()
    }
}

impl ExchangeRequest {
    /// Check the version and field grammar before the machine sends the request.
    pub fn validate(&self) -> Result<(), RequestError> {
        if self.link_version == 0 {
            return Err(RequestError::InvalidField {
                field: "linkVersion",
            });
        }
        if self.link_version != LINK_VERSION {
            return Err(RequestError::UnsupportedVersion);
        }
        for (field, valid) in [
            ("machineLabel", text(&self.machine_label, 100)),
            ("checkoutId", hexadecimal(&self.checkout_id, &[16])),
            ("repository", self.repository.validate().is_ok()),
            ("configPath", portable_path(&self.config_path).is_ok()),
            ("headSha", hexadecimal(&self.head_sha, &[40, 64])),
        ] {
            if !valid {
                return Err(RequestError::InvalidField { field });
            }
        }
        Ok(())
    }

    /// Read the version first, then parse and validate a version 1 request.
    pub fn parse(body: &[u8]) -> Result<Self, RequestError> {
        let Ok(fields) = serde_json::from_slice::<Fields<'_>>(body) else {
            return Err(RequestError::InvalidJson);
        };
        let version = match fields.one("linkVersion") {
            Ok(value) => value.get(),
            Err(error) => return Err(field_error("linkVersion", error)),
        };
        if !version.bytes().all(|byte| byte.is_ascii_digit()) || version == "0" {
            return Err(RequestError::InvalidField {
                field: "linkVersion",
            });
        }
        if version.parse::<u32>().ok() != Some(LINK_VERSION) {
            return Err(RequestError::UnsupportedVersion);
        }
        for field in fields.keys() {
            if !FIELDS.contains(&field) {
                return Err(RequestError::UnknownField {
                    field: field.to_owned(),
                });
            }
        }
        let request = Self {
            code: ConnectCode::new(decode::<String>(&fields, "code")?)?,
            link_version: LINK_VERSION,
            mokly_version: cli_version(&fields)?,
            platform: platform(&fields)?,
            machine_label: decode(&fields, "machineLabel")?,
            checkout_id: decode(&fields, "checkoutId")?,
            repository: repository(&fields)?,
            config_path: decode(&fields, "configPath")?,
            branch: branch(&fields)?,
            head_sha: decode(&fields, "headSha")?,
        };
        request.validate()?;
        Ok(request)
    }
}

fn branch(fields: &Fields<'_>) -> Result<Option<Branch>, RequestError> {
    let value: Option<String> = decode(fields, "branch")?;
    match value.map(Branch::new).transpose() {
        Ok(branch) => Ok(branch),
        Err(_) => Err(RequestError::InvalidField { field: "branch" }),
    }
}

fn cli_version(fields: &Fields<'_>) -> Result<CliVersion, RequestError> {
    let version: String = decode(fields, "moklyVersion")?;
    match CliVersion::new(version) {
        Ok(version) => Ok(version),
        Err(_) => Err(RequestError::InvalidField {
            field: "moklyVersion",
        }),
    }
}

fn platform(fields: &Fields<'_>) -> Result<Platform, RequestError> {
    match decode::<String>(fields, "platform")?.as_str() {
        "linux" => Ok(Platform::Linux),
        "macos" => Ok(Platform::Macos),
        _ => Err(RequestError::InvalidField { field: "platform" }),
    }
}

fn repository(fields: &Fields<'_>) -> Result<Repository, RequestError> {
    let object = match fields.object("repository") {
        Ok(object) => object,
        Err(error) => return Err(field_error("repository", error)),
    };
    let invalid = RequestError::InvalidField {
        field: "repository",
    };
    if object
        .keys()
        .any(|key| !matches!(key, "host" | "owner" | "name"))
    {
        return Err(invalid);
    }
    match (
        object.decode("host"),
        object.decode("owner"),
        object.decode("name"),
    ) {
        (Ok(host), Ok(owner), Ok(name)) => Ok(Repository { host, owner, name }),
        _ => Err(invalid),
    }
}

fn decode<T: Scalar>(fields: &Fields<'_>, field: &'static str) -> Result<T, RequestError> {
    match fields.decode(field) {
        Ok(value) => Ok(value),
        Err(error) => Err(field_error(field, error)),
    }
}

fn field_error(field: &'static str, error: FieldError) -> RequestError {
    match error {
        FieldError::Missing => RequestError::MissingField { field },
        FieldError::Duplicate => RequestError::DuplicateField { field },
        FieldError::Invalid => RequestError::InvalidField { field },
    }
}
