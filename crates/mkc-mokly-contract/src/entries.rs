//! Catalogue entries of every kind, for a reader that lists or opens them.
//!
//! `CatalogueIndex` serves the upload and the viewer, which never need these facts. This reader
//! keeps them out of every other parse.

use crate::entries_document::{Document, HistoricalRecord, Step, ViewedRecord, WholeRecord};
use crate::error::Result;
use crate::index::CatalogueIndex;
use crate::index_records::ViewAxes;
use crate::index_validation::path;
use crate::index_values::{ChangeKind, ChangesStatus, ColorScheme, EntryKind};
use crate::json;
use crate::limits::Limits;

/// The entries of one accepted index.
#[derive(Debug)]
pub struct CatalogueEntries {
    changes_status: ChangesStatus,
    entries: Vec<Entry>,
}

/// A current or removed entry in the published catalogue.
#[derive(Debug, PartialEq, Eq)]
pub struct Entry {
    /// Authored-case entry path.
    pub path: Box<str>,
    /// Unchanged producer title.
    pub title: Box<str>,
    /// Parent entry path for a variant.
    pub variant_of: Option<Box<str>>,
    /// Current record's paired base path for a move.
    pub previous_path: Option<Box<str>>,
    /// Kind of catalogue entry, with the facts that only this kind has.
    pub details: EntryDetails,
    /// Whether the entry is present only in the base.
    pub removed: bool,
    /// Producer kind, when the entry contributes to the Changes count.
    pub counted_kind: Option<ChangeKind>,
}

/// The facts of one entry kind, in index order.
#[derive(Debug, PartialEq, Eq)]
pub enum EntryDetails {
    /// A screen or screen variant with its views.
    Screen(Box<[ViewAxes]>),
    /// A component or component variant with its views.
    Component(Box<[ViewAxes]>),
    /// A static page.
    Page,
    /// A document with its colour schemes.
    Document(Box<[ColorScheme]>),
    /// A use case with the screen path of each step.
    UseCase(Box<[Box<str>]>),
}

impl Entry {
    /// Kind of catalogue entry, including for a removed record.
    pub fn kind(&self) -> EntryKind {
        match self.details {
            EntryDetails::Screen(_) => EntryKind::Screen,
            EntryDetails::Component(_) => EntryKind::Component,
            EntryDetails::Page => EntryKind::Page,
            EntryDetails::Document(_) => EntryKind::Document,
            EntryDetails::UseCase(_) => EntryKind::UseCase,
        }
    }
}

impl CatalogueEntries {
    /// Accept exactly the indexes that `CatalogueIndex` accepts, then read their entries. The
    /// first parse ends before the second one starts, so one parse is in memory at a time.
    pub fn parse(bytes: &[u8], limits: Limits) -> Result<Self> {
        let changes_status = CatalogueIndex::parse(bytes, limits)?.changes_status();
        Ok(Self {
            changes_status,
            entries: project(json::decode(bytes)?, limits),
        })
    }

    /// Producer-reported Changes availability.
    pub fn changes_status(&self) -> ChangesStatus {
        self.changes_status
    }

    /// Current entries by kind, then removed entries of a known kind, each in index order.
    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }
}

fn project(document: Document, limits: Limits) -> Vec<Entry> {
    let mut entries = Vec::with_capacity(document.len());
    let viewed = |record: ViewedRecord, details: fn(Box<[ViewAxes]>) -> EntryDetails| Entry {
        path: record.path,
        title: record.title,
        variant_of: valid_path(record.variant_of, limits),
        previous_path: record.previous_path,
        details: details(record.views),
        removed: false,
        counted_kind: record.changes.counted_kind(),
    };
    let whole = |record: WholeRecord, kind: EntryKind| Entry {
        path: record.path,
        title: record.title,
        variant_of: valid_path(record.variant_of, limits),
        previous_path: record.previous_path,
        details: details(kind, None, record.color_schemes, record.steps, limits),
        removed: false,
        counted_kind: record.changes.counted_kind(),
    };
    let components = document.components.into_iter();
    entries.extend(components.map(|record| viewed(record, EntryDetails::Component)));
    for (records, kind) in [
        (document.documents, EntryKind::Document),
        (document.pages, EntryKind::Page),
    ] {
        entries.extend(records.into_iter().map(|record| whole(record, kind)));
    }
    let screens = document.screens.into_iter();
    entries.extend(screens.map(|record| viewed(record, EntryDetails::Screen)));
    let use_cases = document.use_cases.into_iter();
    entries.extend(use_cases.map(|record| whole(record, EntryKind::UseCase)));
    let removed_entries = document.removed_entries.into_iter();
    entries.extend(removed_entries.filter_map(|record| removed(record.entry, limits)));
    entries
}

fn removed(record: HistoricalRecord, limits: Limits) -> Option<Entry> {
    Some(Entry {
        details: details(
            record.kind?,
            record.views,
            record.color_schemes,
            record.steps,
            limits,
        ),
        path: record.path,
        title: record.title,
        variant_of: valid_path(record.variant_of, limits),
        previous_path: None,
        removed: true,
        counted_kind: record.changes.counted_kind(),
    })
}

fn details(
    kind: EntryKind,
    views: Option<Box<[ViewAxes]>>,
    color_schemes: Option<Box<[ColorScheme]>>,
    steps: Option<Vec<Step>>,
    limits: Limits,
) -> EntryDetails {
    match kind {
        EntryKind::Screen => EntryDetails::Screen(views.unwrap_or_default()),
        EntryKind::Component => EntryDetails::Component(views.unwrap_or_default()),
        EntryKind::Page => EntryDetails::Page,
        EntryKind::Document => EntryDetails::Document(color_schemes.unwrap_or_default()),
        EntryKind::UseCase => EntryDetails::UseCase(
            steps
                .unwrap_or_default()
                .into_iter()
                .filter_map(|step| valid_path(Some(step.screen_path), limits))
                .collect(),
        ),
    }
}

fn valid_path(value: Option<Box<str>>, limits: Limits) -> Option<Box<str>> {
    value.filter(|value| path(value, limits).is_ok())
}

#[cfg(test)]
#[path = "_tests_/entries_tests.rs"]
mod tests;
