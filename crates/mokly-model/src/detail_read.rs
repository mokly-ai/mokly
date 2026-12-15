//! One read detail file: its head, its record table and its entries, each kept once.

use std::collections::BTreeMap;

use crate::axes::EntryKind;
use crate::controls::ComponentControl;
use crate::detail_entry_read::EntryRead;
use crate::detail_placement::owns_head_fields;
use crate::detail_records::{RecordTable, TableInstance};
use crate::prop_schema::PropSchema;
use crate::public_detail::UsageRow;
use crate::public_detail_file::{DetailFile, DetailFileEntry};
use crate::public_metadata::CatalogueIdentity;
use crate::usage::{ComponentRangeRecord, ComponentSlotRecord};

/// A checked family or historical detail file.
///
/// It keeps the head, the record table and the entries once. Each table record has its keys
/// and props digest computed once. A view's records, with their `order`, are built only when a
/// caller reads that view, and they borrow the table records.
#[derive(Debug, PartialEq)]
pub struct DetailFileRead {
    schema_version: u32,
    identity: CatalogueIdentity,
    detail_id: String,
    revision: Option<u64>,
    snapshot_id: Option<String>,
    kind: EntryKind,
    path: String,
    prop_schema: Option<PropSchema>,
    controls: Option<BTreeMap<String, ComponentControl>>,
    control_order: Option<Vec<String>>,
    used_by: Option<Vec<UsageRow>>,
    affected: Option<Vec<UsageRow>>,
    table: RecordTable,
    entries: Vec<DetailFileEntry>,
}

impl DetailFileRead {
    /// Keep a decoded file whose record table the reader has already checked.
    pub(crate) fn new(
        file: DetailFile,
        revision: Option<u64>,
        snapshot_id: Option<String>,
        table: RecordTable,
    ) -> Self {
        Self {
            schema_version: file.schema_version,
            identity: file.identity,
            detail_id: file.detail_id,
            revision,
            snapshot_id,
            kind: file.kind,
            path: file.path,
            prop_schema: file.prop_schema,
            controls: file.controls,
            control_order: file.control_order,
            used_by: file.used_by,
            affected: file.affected,
            table,
            entries: file.entries,
        }
    }

    /// The entry detail version, 5.
    pub fn schema_version(&self) -> u32 {
        self.schema_version
    }

    /// The catalogue identity.
    pub fn identity(&self) -> &CatalogueIdentity {
        &self.identity
    }

    /// The content identity of the file.
    pub fn detail_id(&self) -> &str {
        &self.detail_id
    }

    /// The publication revision of a current family file.
    pub fn revision(&self) -> Option<u64> {
        self.revision
    }

    /// The snapshot identity of a historical file.
    pub fn snapshot_id(&self) -> Option<&str> {
        self.snapshot_id.as_deref()
    }

    /// The kind shared by the entries.
    pub fn kind(&self) -> EntryKind {
        self.kind
    }

    /// The parent path, or the path of the removed entry.
    pub fn path(&self) -> &str {
        &self.path
    }

    /// The prop schema of a screen or component file.
    pub fn prop_schema(&self) -> Option<&PropSchema> {
        self.prop_schema.as_ref()
    }

    /// The controls of a screen or component file.
    pub fn controls(&self) -> Option<&BTreeMap<String, ComponentControl>> {
        self.controls.as_ref()
    }

    /// The editable properties of a screen or component file, in declaration order.
    pub fn control_order(&self) -> Option<&[String]> {
        self.control_order.as_deref()
    }

    /// The current consumer rows of the file, when proven.
    pub fn used_by(&self) -> Option<&[UsageRow]> {
        self.used_by.as_deref()
    }

    /// The affected consumer rows of the file, when proven.
    pub fn affected(&self) -> Option<&[UsageRow]> {
        self.affected.as_deref()
    }

    /// The table instances in first-seen order.
    pub fn instances(&self) -> &[TableInstance] {
        &self.table.instances
    }

    /// The table slots in first-seen order.
    pub fn slots(&self) -> &[ComponentSlotRecord] {
        &self.table.slots
    }

    /// The table ranges in first-seen order.
    pub fn ranges(&self) -> &[ComponentRangeRecord] {
        &self.table.ranges
    }

    /// The parent and its variants in authored order, or the one removed entry.
    pub fn entries(&self) -> impl ExactSizeIterator<Item = EntryRead<'_>> {
        self.entries.iter().enumerate().map(|(position, entry)| {
            EntryRead::new(self, entry, owns_head_fields(self.kind, position))
        })
    }

    pub(crate) fn table(&self) -> &RecordTable {
        &self.table
    }
}

#[cfg(test)]
#[path = "_tests_/detail_read_tests.rs"]
mod detail_read_tests;
