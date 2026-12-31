//! Retained metadata charge shared by compact cache entries and comparison captures.

use std::collections::BTreeMap;
use std::mem;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_html::composition::Composed;
use mokly_html::links::Reference;

use crate::export_memory::ExportObserver;
use crate::{document_capacity, document_usage};

/// Charge Rust metadata that stays outside the compressed tree payload.
pub(crate) fn metadata(document: &Composed) -> usize {
    metadata_observed(document, None)
}

pub(crate) fn metadata_observed(
    document: &Composed,
    observer: Option<&dyn ExportObserver>,
) -> usize {
    document_usage::usage_observed(&document.usage, observer)
        + warnings(&document.warnings)
        + strings(&document.resources)
        + strings(&document.components)
        + document.links.capacity() * mem::size_of::<Reference>()
        + document
            .links
            .iter()
            .map(|link| {
                link.source_route.capacity()
                    + link.target.capacity()
                    + link.fragment.as_ref().map_or(0, String::capacity)
            })
            .sum::<usize>()
        + repository_loads(&document.repository_loads)
}

pub(crate) fn repository_loads(values: &BTreeMap<String, String>) -> usize {
    let (bytes, charge) = document_capacity::repository_loads(values);
    bytes + charge
}

pub(crate) fn strings(strings: &Vec<String>) -> usize {
    strings.capacity() * mem::size_of::<String>()
        + strings.iter().map(String::capacity).sum::<usize>()
}

pub(crate) fn warnings(warnings: &Vec<Warning>) -> usize {
    warnings.capacity() * mem::size_of::<Warning>()
        + warnings
            .iter()
            .map(|warning| {
                warning.message.heap_bytes()
                    + match &warning.subject {
                        WarningSubject::Route(path)
                        | WarningSubject::Entry(path)
                        | WarningSubject::Component(path)
                        | WarningSubject::Folder(path)
                        | WarningSubject::Configuration(path) => path.capacity(),
                    }
            })
            .sum::<usize>()
}
