//! Stable material, instance, and receiving-slot digest preimages.

use sha2::{Digest, Sha256};

use crate::canonical::compare_utf16;
use crate::data::Props;
use crate::usage::ComponentInputOwner;
use crate::wire_decode::{self, WireError};
use crate::wire_props::{self, ComponentWireProps};

/// Hash UTF-8 bytes to a lowercase SHA-256 digest.
pub fn digest(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut output = String::with_capacity(64);
    for byte in Sha256::digest(bytes) {
        output.push(HEX[(byte >> 4) as usize] as char);
        output.push(HEX[(byte & 0x0f) as usize] as char);
    }
    output
}

/// Hash normalized props under the Review material encoding.
pub fn props_key(props: &Props) -> String {
    wire_props_key(&wire_props::encode(props))
}

/// Decode wire props, and hash the same wire props under the Review material
/// encoding. Only props that the decode accepts get a key, and the key equals
/// `props_key` of the decoded props.
pub fn decode_keyed(props: &ComponentWireProps) -> Result<(Props, String), WireError> {
    let decoded = wire_decode::decode(props)?;
    Ok((decoded, wire_props_key(props)))
}

/// Hash wire props as given. The preimage equals that of `props_key` only
/// for props that `wire_decode::decode` accepts, so only `decode_keyed` and
/// `props_key` call it.
fn wire_props_key(props: &ComponentWireProps) -> String {
    let mut fields: Vec<_> = props.iter().collect();
    fields.sort_by(|a, b| compare_utf16(a.0, b.0));
    let bytes = serde_json::to_vec(&("object", fields))
        .expect("tagged props contain only JSON data, string keys, and ordered field pairs");
    digest(&bytes)
}

/// Hash an instance's input scope and validated local id.
pub fn instance_key(owner: &ComponentInputOwner, slot: Option<&str>, id: &str) -> String {
    let (kind, key) = match owner {
        ComponentInputOwner::Entry => ("entry", None),
        ComponentInputOwner::Instance { instance_key } => ("instance", Some(instance_key.as_str())),
    };
    let bytes = serde_json::to_vec(&("mokly-instance-v1", kind, key, slot, id))
        .expect("instance key preimages contain only strings and optional strings");
    digest(&bytes)
}

/// Hash a receiving instance and declared slot name.
pub fn slot_key(instance: &str, name: &str) -> String {
    let bytes = serde_json::to_vec(&("mokly-slot-v1", instance, name))
        .expect("slot key preimages contain only strings");
    digest(&bytes)
}

/// Hash a historical record identity without metadata, time, or transient generations.
pub fn historical_snapshot_key(catalogue: &str, commit: &str, kind: &str, path: &str) -> String {
    let bytes = serde_json::to_vec(&(
        "mokly-historical-snapshot-v3",
        catalogue,
        "base",
        commit,
        kind,
        path,
    ))
    .expect("historical snapshot key preimages contain only strings");
    digest(&bytes)
}

/// Hash the stable origin-scoped configuration identity.
pub fn catalogue_key(config_path: &str) -> String {
    let bytes = serde_json::to_vec(&("mokly-catalogue-v1", config_path))
        .expect("catalogue key preimages contain only strings");
    digest(&bytes)
}

#[cfg(test)]
#[path = "_tests_/material_tests.rs"]
mod material_tests;
