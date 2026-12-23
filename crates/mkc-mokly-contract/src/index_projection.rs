//! Build the publication facts once, preserving producer record and view order.

use crate::index::CatalogueIndex;
use crate::index_document::{CurrentRecord, Document, Step};
use crate::index_records::{ChangesCount, CountedRecord, Entry, Screen};
use crate::index_values::{ChangeBucket, ChangeKind, EntryKind};

pub(crate) fn project(document: Document) -> CatalogueIndex {
    let mut records = Vec::new();
    let mut entries = Vec::new();
    entries.extend(current(document.components, EntryKind::Component));
    entries.extend(current(document.documents, EntryKind::Document));
    entries.extend(current(document.pages, EntryKind::Page));
    let mut screens = Vec::with_capacity(document.screens.len());
    for record in document.screens {
        screens.push(Screen {
            path: record.path.clone(),
            title: record.title.clone(),
            views: record.views.clone(),
        });
        entries.push(Entry {
            path: record.path,
            title: record.title,
            kind: EntryKind::Screen,
            variant_of: record.variant_of,
            previous_path: record.previous_path,
            views: record.views,
            color_schemes: Vec::new(),
            steps: Vec::new(),
            removed: false,
            counted_kind: record.changes.counted_kind(),
        });
    }
    entries.extend(current(document.use_cases, EntryKind::UseCase));
    records.extend(entries.iter().filter_map(|entry| {
        counted(
            &entry.path,
            &entry.title,
            entry.previous_path.as_deref(),
            entry.counted_kind,
        )
    }));
    for removed in document.removed_entries {
        let record = removed.entry;
        records.extend(counted(
            &record.path,
            &record.title,
            None,
            record.changes.counted_kind(),
        ));
        if let Some(kind) = record.kind {
            entries.push(Entry {
                path: record.path,
                title: record.title,
                kind,
                variant_of: record.variant_of,
                previous_path: None,
                views: record.views.unwrap_or_default(),
                color_schemes: record.color_schemes.unwrap_or_default(),
                steps: step_paths(record.steps),
                removed: true,
                counted_kind: record.changes.counted_kind(),
            });
        }
    }
    let mut counts = ChangesCount::default();
    for record in &records {
        match record.kind.bucket() {
            ChangeBucket::Added => counts.added += 1,
            ChangeBucket::Removed => counts.removed += 1,
            ChangeBucket::Changed => counts.changed += 1,
        }
        counts.moved += u64::from(record.previous_path.is_some());
    }
    CatalogueIndex {
        base: document.base,
        base_commit: document.base_commit,
        changes_status: document.changes_status,
        comparison_generation: document.comparison_url,
        counted_records: records,
        current_screens: screens,
        entries,
        counts,
    }
}

fn current(records: Vec<CurrentRecord>, kind: EntryKind) -> impl Iterator<Item = Entry> {
    records.into_iter().map(move |record| Entry {
        path: record.path,
        title: record.title,
        kind,
        variant_of: record.variant_of,
        previous_path: record.previous_path,
        views: record.views.unwrap_or_default(),
        color_schemes: record.color_schemes.unwrap_or_default(),
        steps: step_paths(record.steps),
        removed: false,
        counted_kind: record.changes.counted_kind(),
    })
}

fn step_paths(steps: Option<Vec<Step>>) -> Vec<String> {
    steps
        .unwrap_or_default()
        .into_iter()
        .map(|step| step.screen_path)
        .collect()
}

fn counted(
    path: &str,
    title: &str,
    previous_path: Option<&str>,
    kind: Option<ChangeKind>,
) -> Option<CountedRecord> {
    let kind = kind?;
    Some(CountedRecord {
        path: path.to_owned(),
        title: title.to_owned(),
        previous_path: previous_path.map(str::to_owned),
        kind,
    })
}
