//! Postcard records for logical component usage and physical placements.

use mokly_model::usage::{
    CatalogueUsage, ComponentInstanceRecord, ComponentRangeRecord, ComponentRangeTarget,
    ComponentSlotRecord,
};
use serde::{Deserialize, Serialize};

use crate::document_records::OwnerRecord;
use crate::packed_instance::InstanceRecord;

#[derive(Deserialize, Serialize)]
pub(crate) enum UsageRecord {
    Pending,
    Unavailable,
    Ready {
        instances: Vec<InstanceRecord>,
        slots: Vec<SlotRecord>,
        ranges: Vec<RangeRecord>,
    },
}

impl From<CatalogueUsage> for UsageRecord {
    fn from(usage: CatalogueUsage) -> Self {
        match usage {
            CatalogueUsage::Pending => Self::Pending,
            CatalogueUsage::Unavailable => Self::Unavailable,
            CatalogueUsage::Ready {
                instances,
                slots,
                ranges,
            } => Self::Ready {
                instances: instances.into_iter().map(InstanceRecord::from).collect(),
                slots: slots.into_iter().map(SlotRecord::from).collect(),
                ranges: ranges.into_iter().map(RangeRecord::from).collect(),
            },
        }
    }
}

impl From<UsageRecord> for CatalogueUsage {
    fn from(usage: UsageRecord) -> Self {
        match usage {
            UsageRecord::Pending => Self::Pending,
            UsageRecord::Unavailable => Self::Unavailable,
            UsageRecord::Ready {
                instances,
                slots,
                ranges,
            } => Self::Ready {
                instances: instances
                    .into_iter()
                    .map(ComponentInstanceRecord::from)
                    .collect(),
                slots: slots.into_iter().map(ComponentSlotRecord::from).collect(),
                ranges: ranges.into_iter().map(ComponentRangeRecord::from).collect(),
            },
        }
    }
}

#[derive(Deserialize, Serialize)]
pub(crate) struct SlotRecord {
    key: String,
    instance_key: String,
    name: String,
    owner: OwnerRecord,
    source_slot_key: Option<String>,
}

impl From<ComponentSlotRecord> for SlotRecord {
    fn from(slot: ComponentSlotRecord) -> Self {
        let ComponentSlotRecord {
            key,
            instance_key,
            name,
            owner,
            source_slot_key,
        } = slot;
        Self {
            key,
            instance_key,
            name,
            owner: OwnerRecord::from(&owner),
            source_slot_key,
        }
    }
}

impl From<SlotRecord> for ComponentSlotRecord {
    fn from(slot: SlotRecord) -> Self {
        let SlotRecord {
            key,
            instance_key,
            name,
            owner,
            source_slot_key,
        } = slot;
        Self {
            key,
            instance_key,
            name,
            owner: owner.into(),
            source_slot_key,
        }
    }
}

#[derive(Deserialize, Serialize)]
pub(crate) struct RangeRecord {
    id: String,
    target: RangeTargetRecord,
    parent_id: Option<String>,
}

impl From<ComponentRangeRecord> for RangeRecord {
    fn from(range: ComponentRangeRecord) -> Self {
        let ComponentRangeRecord {
            id,
            target,
            parent_id,
        } = range;
        Self {
            id,
            target: target.into(),
            parent_id,
        }
    }
}

impl From<RangeRecord> for ComponentRangeRecord {
    fn from(range: RangeRecord) -> Self {
        let RangeRecord {
            id,
            target,
            parent_id,
        } = range;
        Self {
            id,
            target: target.into(),
            parent_id,
        }
    }
}

#[derive(Deserialize, Serialize)]
enum RangeTargetRecord {
    Instance { instance_key: String },
    Slot { slot_key: String },
    Root,
}

impl From<ComponentRangeTarget> for RangeTargetRecord {
    fn from(target: ComponentRangeTarget) -> Self {
        match target {
            ComponentRangeTarget::Instance { instance_key } => Self::Instance { instance_key },
            ComponentRangeTarget::Slot { slot_key } => Self::Slot { slot_key },
            ComponentRangeTarget::Root => Self::Root,
        }
    }
}

impl From<RangeTargetRecord> for ComponentRangeTarget {
    fn from(target: RangeTargetRecord) -> Self {
        match target {
            RangeTargetRecord::Instance { instance_key } => Self::Instance { instance_key },
            RangeTargetRecord::Slot { slot_key } => Self::Slot { slot_key },
            RangeTargetRecord::Root => Self::Root,
        }
    }
}
