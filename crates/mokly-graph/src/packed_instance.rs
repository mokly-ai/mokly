//! Postcard records for one logical component instance and its authored source.

use std::collections::BTreeMap;

use mokly_model::usage::{ComponentInstanceRecord, ComponentSourceLocation};
use serde::{Deserialize, Serialize};

use crate::document_records::OwnerRecord;
use crate::packed_wire_props::WireValueRecord;

#[derive(Deserialize, Serialize)]
pub(crate) struct InstanceRecord {
    key: String,
    id: String,
    component_id: String,
    owner: OwnerRecord,
    slot_key: Option<String>,
    order: u64,
    props: BTreeMap<String, WireValueRecord>,
    props_key: String,
    source: Option<InvocationSourceRecord>,
}

impl From<ComponentInstanceRecord> for InstanceRecord {
    fn from(instance: ComponentInstanceRecord) -> Self {
        let ComponentInstanceRecord {
            key,
            id,
            component_id,
            owner,
            slot_key,
            order,
            props,
            props_key,
            source,
        } = instance;
        Self {
            key,
            id,
            component_id,
            owner: OwnerRecord::from(&owner),
            slot_key,
            order,
            props: props
                .into_iter()
                .map(|(key, value)| (key, value.into()))
                .collect(),
            props_key,
            source: source.map(InvocationSourceRecord::from),
        }
    }
}

impl From<InstanceRecord> for ComponentInstanceRecord {
    fn from(instance: InstanceRecord) -> Self {
        let InstanceRecord {
            key,
            id,
            component_id,
            owner,
            slot_key,
            order,
            props,
            props_key,
            source,
        } = instance;
        Self {
            key,
            id,
            component_id,
            owner: owner.into(),
            slot_key,
            order,
            props: props
                .into_iter()
                .map(|(key, value)| (key, value.into()))
                .collect(),
            props_key,
            source: source.map(ComponentSourceLocation::from),
        }
    }
}

#[derive(Deserialize, Serialize)]
struct InvocationSourceRecord {
    path: String,
    line: u64,
    column: u64,
}

impl From<ComponentSourceLocation> for InvocationSourceRecord {
    fn from(source: ComponentSourceLocation) -> Self {
        let ComponentSourceLocation { path, line, column } = source;
        Self { path, line, column }
    }
}

impl From<InvocationSourceRecord> for ComponentSourceLocation {
    fn from(source: InvocationSourceRecord) -> Self {
        let InvocationSourceRecord { path, line, column } = source;
        Self { path, line, column }
    }
}
