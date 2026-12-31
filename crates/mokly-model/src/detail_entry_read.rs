//! Borrowed reads of the entries and views of one detail file.

use std::collections::BTreeMap;

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::controls::ComponentControl;
use crate::detail_read::DetailFileRead;
use crate::detail_records::RecordTable;
use crate::detail_usage_read::{self, UsageRead};
use crate::evidence::ViewEvidence;
use crate::member_controls::MemberControls;
use crate::prop_schema::PropSchema;
use crate::public_detail::{DetailMetadata, DocumentKey, UsageRow};
use crate::public_detail_file::{
    DetailFileEntry, DetailFileUsage, DetailFileView, DetailFileWorkspace,
};
use crate::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use crate::wire_props::ComponentWireProps;

/// One entry of a file, with the head fields that it owns under the placement rule.
/// `member_controls` gives the schema, the controls and the control order that it uses.
#[derive(Clone, Copy, Debug)]
pub struct EntryRead<'a> {
    file: &'a DetailFileRead,
    entry: &'a DetailFileEntry,
    owns_head_fields: bool,
}

impl<'a> EntryRead<'a> {
    pub(crate) fn new(
        file: &'a DetailFileRead,
        entry: &'a DetailFileEntry,
        owns_head_fields: bool,
    ) -> Self {
        Self {
            file,
            entry,
            owns_head_fields,
        }
    }

    /// The complete entry path.
    pub fn path(&self) -> &'a str {
        &self.entry.path
    }

    /// The kind of the file.
    pub fn kind(&self) -> EntryKind {
        self.file.kind()
    }

    /// The display text.
    pub fn details(&self) -> &'a DetailMetadata {
        &self.entry.details
    }

    /// The direct comparison reasons of an included entry.
    pub fn reasons(&self) -> Option<&'a [EntryChangeReason]> {
        self.entry.reasons.as_deref()
    }

    /// The base address of a comparable current visual entry.
    pub fn before(&self) -> Option<&'a ReviewEntryAddress> {
        self.entry.before.as_ref()
    }

    /// The complete props of a visual entry.
    pub fn props(&self) -> Option<&'a ComponentWireProps> {
        self.entry.props.as_ref()
    }

    /// A page's document key.
    pub fn document_key(&self) -> Option<&'a str> {
        self.entry.document_key.as_deref()
    }

    /// A document's keys by scheme.
    pub fn document_keys(&self) -> Option<&'a [DocumentKey]> {
        self.entry.document_keys.as_deref()
    }

    /// The ready evidence of a page.
    pub fn resource_evidence(&self) -> Option<&'a ViewEvidence> {
        self.entry.resource_evidence.as_ref()
    }

    /// The workspace fields of this entry, when the usage lists are proven.
    pub fn workspace(&self) -> Option<&'a DetailFileWorkspace> {
        self.entry.workspace.as_ref()
    }

    /// Whether this entry owns the schema fields and the usage lists of the head.
    pub(crate) fn owns_head_fields(&self) -> bool {
        self.owns_head_fields
    }

    /// The head schema, when this entry owns it.
    pub fn prop_schema(&self) -> Option<&'a PropSchema> {
        self.file.prop_schema().filter(|_| self.owns_head_fields)
    }

    /// The head controls, when this entry owns them.
    pub fn controls(&self) -> Option<&'a BTreeMap<String, ComponentControl>> {
        self.file.controls().filter(|_| self.owns_head_fields)
    }

    /// The head control order, when this entry owns it.
    pub fn control_order(&self) -> Option<&'a [String]> {
        self.file.control_order().filter(|_| self.owns_head_fields)
    }

    /// A current component variant's own controls, present only when they differ from the
    /// head's.
    pub fn own_controls(&self) -> Option<&'a BTreeMap<String, ComponentControl>> {
        self.entry.controls.as_ref()
    }

    /// The prop schema, controls and control order that this member uses, in a screen or
    /// component file.
    pub fn member_controls(&self) -> Option<MemberControls<'a>> {
        MemberControls::resolve(
            self.file.prop_schema(),
            self.file.controls(),
            self.file.control_order(),
            self.own_controls(),
        )
    }

    /// The head's current consumer rows, when this entry owns them.
    pub fn used_by(&self) -> Option<&'a [UsageRow]> {
        self.file.used_by().filter(|_| self.owns_head_fields)
    }

    /// The head's affected consumer rows, when this entry owns them.
    pub fn affected(&self) -> Option<&'a [UsageRow]> {
        self.file.affected().filter(|_| self.owns_head_fields)
    }

    /// The views in index order, empty for pages, documents and use cases.
    pub fn views(&self) -> impl ExactSizeIterator<Item = ViewRead<'a>> + use<'a> {
        let table = self.file.table();
        self.entry
            .views
            .iter()
            .map(move |view| ViewRead { table, view })
    }
}

/// One view of an entry.
#[derive(Clone, Copy, Debug)]
pub struct ViewRead<'a> {
    table: &'a RecordTable,
    view: &'a DetailFileView,
}

impl<'a> ViewRead<'a> {
    /// The viewport axis.
    pub fn viewport(&self) -> Viewport {
        self.view.viewport
    }

    /// The color scheme axis.
    pub fn color_scheme(&self) -> ColorScheme {
        self.view.color_scheme
    }

    /// The render graph document key.
    pub fn document_key(&self) -> &'a str {
        &self.view.document_key
    }

    /// The ready review state.
    pub fn state(&self) -> Option<ReviewState> {
        self.view.state
    }

    /// The ready ignore ids, sorted and unique.
    pub fn ignored_ids(&self) -> Option<&'a [String]> {
        self.view.ignored_ids.as_deref()
    }

    /// The ready public comparison evidence.
    pub fn resource_evidence(&self) -> Option<&'a ViewEvidence> {
        self.view.resource_evidence.as_ref()
    }

    /// Whether a same-path view has equal before and head document bytes.
    pub fn same_document(&self) -> bool {
        self.view.same_document.is_some()
    }

    /// Whether this current view has a browser runtime.
    pub fn live(&self) -> bool {
        self.view.live.is_some()
    }

    /// Build this view's records from its positions. They borrow the table records.
    pub fn usage(&self) -> UsageRead<'a> {
        detail_usage_read::read(self.table, &self.view.usage)
    }

    pub(crate) fn table(&self) -> &'a RecordTable {
        self.table
    }

    pub(crate) fn positions(&self) -> &'a DetailFileUsage {
        &self.view.usage
    }
}
