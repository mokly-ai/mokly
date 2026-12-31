//! Readers gate format numbers before decoding any payload shape.

use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use thiserror::Error;

use crate::deployment::DeploymentFileV1;
use crate::detail_decode;
use crate::detail_read::DetailFileRead;
use crate::namespace;
use crate::public_detail::LiveDescriptorV3;
use crate::public_detail_file::EntryDetailV6;
use crate::public_index::CatalogueReadModel;
use crate::public_privacy;
use crate::read_contract::ContractViolation;
use crate::read_decode::value;
use crate::{bounded_json, public_validation, versions};

/// The boundary name of the catalogue index in each read failure.
const INDEX: &str = "catalogue index";

/// Typed public read failure.
#[derive(Debug, Error)]
pub enum ReadError {
    /// Unsupported or missing format number, checked before payload fields.
    #[error(
        "[mokly-model/version] {boundary} requires schemaVersion {expected}; received {received}", received = version_text(.received)
    )]
    Version {
        /// Versioned boundary name.
        boundary: &'static str,
        /// Supported format number.
        expected: u32,
        /// Supplied version, absent when missing or not an integer.
        received: Option<u64>,
    },
    /// Malformed JSON or current-version structure.
    #[error("[mokly-model/read] invalid {boundary}: {source}")]
    Invalid {
        /// Versioned boundary name.
        boundary: &'static str,
        /// Original decoder error.
        source: serde_json::Error,
    },
    /// A payload violates a boundary contract.
    #[error("[mokly-model/read] invalid {boundary}: {message}")]
    Contract {
        /// Versioned boundary name.
        boundary: &'static str,
        /// Validation detail.
        message: ContractViolation,
    },
}

/// Parse a catalogue index, and check only its version.
///
/// Each index reader takes this gate. A consumer that trusts the content, as
/// the viewer does, decodes the value with its own rule. Read every other
/// index with [`index`] or [`index_lenient`].
pub fn index_value(bytes: &[u8]) -> Result<Value, ReadError> {
    gated(bytes, INDEX, versions::CATALOGUE_INDEX)
}

/// Decode a catalogue index after its version gate.
///
/// This strict reader checks the current writer's output and rejects unknown
/// fields, such as an optional field that a later release removed under the
/// same version. Read published bytes with [`index_lenient`].
pub fn index(text: &str) -> Result<CatalogueReadModel, ReadError> {
    index_with_mode(text, Mode::Strict)
}

/// Decode a receiver's index, checking its version, content, and public-data privacy.
/// Unknown record fields are ignored, while misplaced union fields remain invalid.
pub fn index_lenient(text: &str) -> Result<CatalogueReadModel, ReadError> {
    index_with_mode(text, Mode::Lenient)
}

fn index_with_mode(text: &str, mode: Mode) -> Result<CatalogueReadModel, ReadError> {
    let value = payload(text, INDEX, versions::CATALOGUE_INDEX, mode)?;
    public_validation::check_id_placement(&value)?;
    crate::removed_validation::check_live_placement(&value)?;
    let index = shape(value, INDEX, mode)?;
    public_validation::validate(&index)?;
    Ok(index)
}

/// Decode the static deployment file after its version gate.
pub fn deployment(text: &str) -> Result<DeploymentFileV1, ReadError> {
    let deployment: DeploymentFileV1 = decode(text, "deployment file", versions::DEPLOYMENT_FILE)?;
    if !public_validation::hash(&deployment.deployment_id) {
        return Err(ReadError::Contract {
            boundary: "deployment file",
            message: ContractViolation::Identity,
        });
    }
    Ok(deployment)
}

/// Decode and check a detail file. The read keeps its head, record table and entries once.
///
/// This strict reader checks the current writer's output and rejects unknown
/// fields. Read published bytes with [`detail_lenient`].
pub fn detail(text: &str) -> Result<DetailFileRead, ReadError> {
    detail_decode::read(detail_wire(text, Mode::Strict)?)
}

/// Decode a receiver's detail file, checking known fields and public-data privacy.
/// Contextual usage checks need the index and the component family files.
pub fn detail_lenient(text: &str) -> Result<DetailFileRead, ReadError> {
    detail_decode::read(detail_wire(text, Mode::Lenient)?)
}

fn detail_wire(text: &str, mode: Mode) -> Result<EntryDetailV6, ReadError> {
    let boundary = "entry detail";
    let mut value = payload(text, boundary, versions::ENTRY_DETAIL, mode)?;
    detail_decode::check_placement(&value)?;
    detail_decode::place_optional_fields(&mut value, mode == Mode::Lenient)?;
    shape(value, boundary, mode)
}

/// Decode a live descriptor after its version gate.
pub fn live(text: &str) -> Result<LiveDescriptorV3, ReadError> {
    let live: LiveDescriptorV3 = decode(text, "live descriptor", versions::LIVE_DESCRIPTOR)?;
    if live.render.url != format!("/{}", namespace::viewer("components/render"))
        || live.render.token.is_empty()
    {
        return Err(ReadError::Contract {
            boundary: "live descriptor",
            message: ContractViolation::RenderCapability,
        });
    }
    Ok(live)
}

fn decode<T: DeserializeOwned + Serialize>(
    text: &str,
    boundary: &'static str,
    expected: u32,
) -> Result<T, ReadError> {
    shape(
        payload(text, boundary, expected, Mode::Strict)?,
        boundary,
        Mode::Strict,
    )
}

#[derive(Clone, Copy, PartialEq)]
enum Mode {
    Strict,
    Lenient,
}

fn payload(
    text: &str,
    boundary: &'static str,
    expected: u32,
    mode: Mode,
) -> Result<Value, ReadError> {
    let value = gated(text.as_bytes(), boundary, expected)?;
    if mode == Mode::Lenient {
        public_privacy::validate(&value, boundary)?;
    }
    Ok(value)
}

/// Parse a payload, and check its format number before any other field.
fn gated(bytes: &[u8], boundary: &'static str, expected: u32) -> Result<Value, ReadError> {
    let value: Value = match bounded_json::from_slice(bytes) {
        Ok(value) => value,
        Err(source) => return Err(ReadError::Invalid { boundary, source }),
    };
    let received = value.get("schemaVersion").and_then(Value::as_u64);
    if received != Some(u64::from(expected)) {
        return Err(ReadError::Version {
            boundary,
            expected,
            received,
        });
    }
    Ok(value)
}

fn shape<T: DeserializeOwned + Serialize>(
    value: Value,
    boundary: &'static str,
    mode: Mode,
) -> Result<T, ReadError> {
    if mode == Mode::Lenient {
        return match value::from_value(value) {
            Ok(decoded) => Ok(decoded),
            Err(source) => Err(ReadError::Invalid { boundary, source }),
        };
    }
    let decoded: T = match value::from_value(value.clone()) {
        Ok(value) => value,
        Err(source) => return Err(ReadError::Invalid { boundary, source }),
    };
    let encoded = serde_json::to_value(&decoded)
        .expect("the four public reader types contain only JSON data and string map keys");
    if !known_fields(&value, &encoded) {
        return Err(ReadError::Contract {
            boundary,
            message: ContractViolation::UnknownField,
        });
    }
    Ok(decoded)
}

#[cfg(test)]
#[path = "_tests_/reader_tests.rs"]
mod reader_tests;

fn known_fields(input: &Value, encoded: &Value) -> bool {
    match (input, encoded) {
        (Value::Object(input), Value::Object(encoded)) => input.iter().all(|(key, value)| {
            encoded
                .get(key)
                .is_some_and(|encoded| known_fields(value, encoded))
        }),
        (Value::Array(input), Value::Array(encoded)) => {
            input.len() == encoded.len()
                && input
                    .iter()
                    .zip(encoded)
                    .all(|(input, encoded)| known_fields(input, encoded))
        }
        _ => true,
    }
}

#[cfg(test)]
#[path = "_tests_/public_reader_tests.rs"]
mod public_reader_tests;

#[cfg(test)]
#[path = "_tests_/index_file_record_tests.rs"]
mod index_file_record_tests;

#[cfg(test)]
#[path = "_tests_/detail_reasons_tests.rs"]
mod detail_reasons_tests;

#[cfg(test)]
#[path = "_tests_/public_contract_tests.rs"]
mod public_contract_tests;

#[cfg(test)]
#[path = "_tests_/public_detail_contract_tests.rs"]
mod public_detail_contract_tests;

fn version_text(received: &Option<u64>) -> String {
    received.map_or_else(
        || "missing or not an integer".into(),
        |number| number.to_string(),
    )
}

#[cfg(test)]
#[path = "_tests_/comparison_eligibility_tests.rs"]
mod comparison_eligibility_tests;

#[cfg(test)]
#[path = "_tests_/reader_fixtures.rs"]
pub(crate) mod reader_fixtures;

#[cfg(test)]
#[path = "_tests_/reader_lenient_tests.rs"]
mod reader_lenient_tests;

#[cfg(test)]
#[path = "_tests_/detail_head_tests.rs"]
mod detail_head_tests;

#[cfg(test)]
#[path = "_tests_/detail_own_controls_tests.rs"]
mod detail_own_controls_tests;

#[cfg(test)]
#[path = "_tests_/reader_union_tests.rs"]
mod reader_union_tests;

#[cfg(test)]
#[path = "_tests_/reader_privacy_tests.rs"]
mod reader_privacy_tests;

#[cfg(test)]
#[path = "_tests_/reader_null_tests.rs"]
mod reader_null_tests;

#[cfg(test)]
#[path = "_tests_/reader_live_tests.rs"]
mod reader_live_tests;
