//! Intern distinct records and keep each view's positions in encounter order.

use std::collections::HashMap;
use std::hash::Hash;

use crate::public_detail_file::{DetailFileUsage, DetailRecords};
use crate::usage::{
    CatalogueUsage, ComponentInstanceRecord, ComponentRangeRecord, ComponentSlotRecord,
};

#[derive(Default)]
pub(crate) struct RecordTable<'a> {
    instances: Interned<'a, ComponentInstanceRecord>,
    slots: Interned<'a, ComponentSlotRecord>,
    ranges: Interned<'a, ComponentRangeRecord>,
}

impl<'a> RecordTable<'a> {
    pub(crate) fn usage(&mut self, usage: &'a CatalogueUsage) -> DetailFileUsage {
        match usage {
            CatalogueUsage::Pending => DetailFileUsage::Pending,
            CatalogueUsage::Unavailable => DetailFileUsage::Unavailable,
            CatalogueUsage::Ready {
                instances,
                slots,
                ranges,
            } => DetailFileUsage::Ready {
                instances: self.instances.positions(instances),
                slots: self.slots.positions(slots),
                ranges: self.ranges.positions(ranges),
            },
        }
    }

    pub(crate) fn into_records(self) -> DetailRecords {
        DetailRecords {
            instances: self.instances.records,
            slots: self.slots.records,
            ranges: self.ranges.records,
        }
    }
}

struct Interned<'a, T> {
    positions: HashMap<&'a T, usize>,
    records: Vec<T>,
}

impl<T> Default for Interned<'_, T> {
    fn default() -> Self {
        Self {
            positions: HashMap::new(),
            records: Vec::new(),
        }
    }
}

impl<'a, T: Clone + Eq + Hash> Interned<'a, T> {
    fn positions(&mut self, records: &'a [T]) -> Vec<usize> {
        records
            .iter()
            .map(|record| {
                *self.positions.entry(record).or_insert_with(|| {
                    let position = self.records.len();
                    self.records.push(record.clone());
                    position
                })
            })
            .collect()
    }
}
