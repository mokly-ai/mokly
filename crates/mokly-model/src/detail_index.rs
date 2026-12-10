//! Borrowed index fields used to validate a current detail.

use crate::axes::{ColorScheme, EntryKind};
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::CatalogueEntry;
use crate::public_records::{
    CatalogueComponent, CatalogueDocument, CataloguePage, CatalogueScreen, CatalogueUseCase,
    CatalogueVisual,
};

pub(crate) struct Record<'a> {
    pub(crate) kind: EntryKind,
    pub(crate) entry: &'a CatalogueEntry,
    pub(crate) detail_id: Option<&'a str>,
    pub(crate) variant_of: Option<&'a str>,
    pub(crate) visual: Option<&'a CatalogueVisual>,
    pub(crate) color_schemes: Option<&'a [ColorScheme]>,
}

impl<'a> Record<'a> {
    fn screen(record: &'a CatalogueScreen) -> Self {
        Self {
            kind: EntryKind::Screen,
            entry: &record.fields().entry,
            detail_id: record.detail_id(),
            variant_of: record.variant_of(),
            visual: Some(&record.fields().visual),
            color_schemes: None,
        }
    }

    fn component(record: &'a CatalogueComponent) -> Self {
        Self {
            kind: EntryKind::Component,
            entry: &record.fields().entry,
            detail_id: record.detail_id(),
            variant_of: record.variant_of(),
            visual: Some(&record.fields().visual),
            color_schemes: None,
        }
    }

    fn page(record: &'a CataloguePage) -> Self {
        Self {
            kind: EntryKind::Page,
            entry: &record.entry,
            detail_id: Some(&record.detail_id),
            variant_of: None,
            visual: None,
            color_schemes: None,
        }
    }

    fn document(record: &'a CatalogueDocument) -> Self {
        Self {
            kind: EntryKind::Document,
            entry: &record.entry,
            detail_id: Some(&record.detail_id),
            variant_of: None,
            visual: None,
            color_schemes: Some(&record.color_schemes),
        }
    }

    fn use_case(record: &'a CatalogueUseCase) -> Self {
        Self {
            kind: EntryKind::UseCase,
            entry: &record.entry,
            detail_id: Some(&record.detail_id),
            variant_of: None,
            visual: None,
            color_schemes: None,
        }
    }
}

pub(crate) fn records(index: &CatalogueReadModel) -> impl Iterator<Item = Record<'_>> {
    index
        .screens
        .iter()
        .map(Record::screen)
        .chain(index.components.iter().map(Record::component))
        .chain(index.pages.iter().map(Record::page))
        .chain(index.documents.iter().map(Record::document))
        .chain(index.use_cases.iter().map(Record::use_case))
}

pub(crate) fn find<'a>(
    index: &'a CatalogueReadModel,
    kind: EntryKind,
    path: &str,
) -> Option<Record<'a>> {
    match kind {
        EntryKind::Screen => index
            .screens
            .iter()
            .find(|record| record.fields().entry.path == path)
            .map(Record::screen),
        EntryKind::Component => index
            .components
            .iter()
            .find(|record| record.fields().entry.path == path)
            .map(Record::component),
        EntryKind::Page => index
            .pages
            .iter()
            .find(|record| record.entry.path == path)
            .map(Record::page),
        EntryKind::Document => index
            .documents
            .iter()
            .find(|record| record.entry.path == path)
            .map(Record::document),
        EntryKind::UseCase => index
            .use_cases
            .iter()
            .find(|record| record.entry.path == path)
            .map(Record::use_case),
    }
}
