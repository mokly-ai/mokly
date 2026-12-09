//! `list_entries`: the current entries of the catalogue, sorted by path.

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::{CatalogueChanges, CatalogueEntry, ChangeKind, ChangesStatus};
use mokly_model::public_records::CatalogueView;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::errors::ToolError;
use super::output::ToolOutput;
use super::schema::ToolName;
use super::set::{self, Context};

/// The arguments of `list_entries`.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, expecting = "an object")]
struct ListInput {
    query: Option<String>,
}

/// The text of the tool: one compact JSON object.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EntryList<'a> {
    revision: u64,
    changes_status: ChangesStatus,
    entries: Vec<EntryLine<'a>>,
}

/// One current entry.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EntryLine<'a> {
    path: &'a str,
    kind: EntryKind,
    title: &'a str,
    source_path: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    variant_of: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    change: Option<ChangeKind>,
    #[serde(skip_serializing_if = "Option::is_none")]
    viewports: Option<Vec<Viewport>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    color_schemes: Option<Vec<ColorScheme>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    steps: Option<Vec<&'a str>>,
}

/// Read the index of serve and give the entry list as one JSON text.
pub(super) async fn list(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let input: ListInput = set::arguments(ToolName::ListEntries, arguments)?;
    let origin = context.origin()?;
    let index = context.index(origin).await?;
    let list = EntryList {
        revision: index.revision,
        changes_status: index.changes_status,
        entries: entries(&index, input.query.as_deref()),
    };
    match serde_json::to_string(&list) {
        Ok(text) => Ok(ToolOutput::text(text)),
        Err(source) => Err(ToolError::Encode { source }),
    }
}

/// Each current entry, variants included, sorted by path. A query keeps the
/// entries whose path or title holds it, in any letter case.
fn entries<'a>(index: &'a CatalogueReadModel, query: Option<&str>) -> Vec<EntryLine<'a>> {
    let screens = index.screens.iter().map(|screen| EntryLine {
        variant_of: screen.variant_of.as_deref(),
        ..with_views(line(&screen.entry, EntryKind::Screen), &screen.visual.views)
    });
    let components = index.components.iter().map(|component| EntryLine {
        variant_of: component.variant_of.as_deref(),
        ..with_views(
            line(&component.entry, EntryKind::Component),
            &component.visual.views,
        )
    });
    let pages = index
        .pages
        .iter()
        .map(|page| line(&page.entry, EntryKind::Page));
    let documents = index.documents.iter().map(|document| EntryLine {
        color_schemes: Some(document.color_schemes.clone()),
        ..line(&document.entry, EntryKind::Document)
    });
    let use_cases = index.use_cases.iter().map(|use_case| EntryLine {
        steps: Some(
            use_case
                .steps
                .iter()
                .map(|step| step.screen_path.as_str())
                .collect(),
        ),
        ..line(&use_case.entry, EntryKind::UseCase)
    });
    let needle = query.map(str::to_lowercase);
    let mut entries: Vec<_> = screens
        .chain(components)
        .chain(pages)
        .chain(documents)
        .chain(use_cases)
        .filter(|entry| {
            needle.as_deref().is_none_or(|needle| {
                entry.path.to_lowercase().contains(needle)
                    || entry.title.to_lowercase().contains(needle)
            })
        })
        .collect();
    entries.sort_by(|left, right| left.path.cmp(right.path));
    entries
}

/// The fields that every kind of entry has.
fn line(entry: &CatalogueEntry, kind: EntryKind) -> EntryLine<'_> {
    let change = match entry.changes {
        CatalogueChanges::Ready { kind, .. } if kind != ChangeKind::Removed => Some(kind),
        _ => None,
    };
    EntryLine {
        path: &entry.path,
        kind,
        title: &entry.title,
        source_path: &entry.details.source_path,
        variant_of: None,
        change,
        viewports: None,
        color_schemes: None,
        steps: None,
    }
}

/// Add the distinct viewports and schemes of the views, in the view order.
fn with_views<'a>(line: EntryLine<'a>, views: &[CatalogueView]) -> EntryLine<'a> {
    let mut viewports = Vec::new();
    let mut schemes = Vec::new();
    for view in views {
        if !viewports.contains(&view.viewport) {
            viewports.push(view.viewport);
        }
        if !schemes.contains(&view.color_scheme) {
            schemes.push(view.color_scheme);
        }
    }
    EntryLine {
        viewports: Some(viewports),
        color_schemes: Some(schemes),
        ..line
    }
}

#[cfg(test)]
#[path = "_tests_/entries_tests.rs"]
mod entries_tests;
