//! `entry_details`: the details of one entry, from the index and the detail
//! file of its family.

use std::collections::BTreeSet;

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::detail_read::DetailFileRead;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::wire_props::ComponentWireProps;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::answer_size::{self, AnswerSize};
use super::component_lines::{self, ComponentLine, Instances};
use super::entries::{self, EntryLine};
use super::errors::ToolError;
use super::output::ToolOutput;
use super::schema::ToolName;
use super::set::{self, Context};
use super::view::ChoiceError;

/// The text that tells the agent how to reach what a cut answer leaves out.
const HINT: &str = "Call describe_element for one element, or render_entry for one view.";

/// The arguments of `entry_details`.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, expecting = "an object")]
struct DetailsInput {
    path: String,
}

/// The answer: one JSON object.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EntryDetails<'a> {
    revision: u64,
    #[serde(flatten)]
    entry: &'a EntryLine<'a>,
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    props: Option<&'a ComponentWireProps>,
    components: Vec<ComponentLine<'a>>,
    views: Vec<ViewLine<'a>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    omitted: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    hint: Option<&'static str>,
}

/// One view of the entry with its instances.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ViewLine<'a> {
    #[serde(skip_serializing_if = "Option::is_none")]
    viewport: Option<Viewport>,
    color_scheme: ColorScheme,
    instances: Instances<'a>,
}

/// Read the index and the detail file of the entry's family, and give the
/// details of the entry within the bound of one answer.
pub(super) async fn details(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let input: DetailsInput = set::arguments(ToolName::EntryDetails, arguments)?;
    let origin = context.origin()?;
    let index = context.index(origin).await?;
    let listed = entries::entries(&index, None);
    let Some(entry) = listed.iter().find(|entry| entry.path() == input.path) else {
        return Err(ToolError::Choice {
            source: ChoiceError::NoEntry { path: input.path },
        });
    };
    let family = entry.variant_of().unwrap_or(entry.path());
    let file = context.detail(origin, family, entry.path()).await?;
    let text = answer(&index, entry, &file)?;
    let mut output = ToolOutput::text(text);
    context.append_rebuild_line(origin, &mut output).await;
    Ok(output)
}

fn encode(value: &EntryDetails<'_>) -> Result<String, ToolError> {
    serde_json::to_string(value).map_err(|source| ToolError::Encode { source })
}

fn listed(view: &ViewLine<'_>) -> usize {
    match &view.instances {
        Instances::Listed(lines) => lines.len(),
        Instances::State(_) => 0,
    }
}

/// The JSON text of the details of `entry`. When it passes the bound of one
/// answer, it keeps every field but the instances, then the instances of the
/// views in order while they fit.
fn answer(
    index: &CatalogueReadModel,
    entry: &EntryLine<'_>,
    file: &DetailFileRead,
) -> Result<String, ToolError> {
    let read = file.entries().find(|read| read.path() == entry.path());
    let views: Vec<ViewLine<'_>> = read
        .iter()
        .flat_map(|read| read.views())
        .map(|view| ViewLine {
            viewport: (entry.kind() == EntryKind::Screen).then(|| view.viewport()),
            color_scheme: view.color_scheme(),
            instances: component_lines::instances(&view.usage()),
        })
        .collect();
    let used: BTreeSet<&str> = views
        .iter()
        .filter_map(|view| match &view.instances {
            Instances::Listed(lines) => Some(lines.iter().map(|line| line.component)),
            Instances::State(_) => None,
        })
        .flatten()
        .filter(|path| *path != entry.path() && Some(*path) != entry.variant_of())
        .collect();
    let details = |views, omitted: Option<usize>| EntryDetails {
        revision: index.revision,
        entry,
        description: read
            .map(|read| read.details().description.as_str())
            .filter(|text| !text.is_empty()),
        props: read.and_then(|read| read.props()),
        components: used
            .iter()
            .map(|path| component_lines::component(index, path))
            .collect(),
        views,
        omitted,
        hint: omitted.map(|_| HINT),
    };
    let whole = encode(&details(views.clone(), None))?;
    if answer_size::fits(&whole) {
        return Ok(whole);
    }
    let total = views.iter().map(listed).sum();
    let mut kept: Vec<ViewLine<'_>> = views
        .iter()
        .map(|view| ViewLine {
            instances: match &view.instances {
                Instances::Listed(_) => Instances::Listed(Vec::new()),
                state => state.clone(),
            },
            ..view.clone()
        })
        .collect();
    let empty = encode(&details(kept.clone(), Some(total)))?;
    let mut size = AnswerSize::new(&empty, total);
    for (view, line) in views.iter().zip(kept.iter_mut()) {
        if let Instances::Listed(lines) = &view.instances {
            let fit = size
                .keep(lines)
                .map_err(|source| ToolError::Encode { source })?;
            line.instances = Instances::Listed(fit.to_vec());
        }
    }
    encode(&details(kept, Some(size.omitted())))
}

#[cfg(test)]
#[path = "_tests_/entry_details_tests.rs"]
mod entry_details_tests;
