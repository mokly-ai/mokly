//! `describe_element`: find a described element in one view as serve renders
//! it now, and describe it.

use std::collections::BTreeMap;
use std::time::Duration;

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::detail_usage_read::UsageRead;
use mokly_model::usage::ComponentRangeTarget;
use mokly_model::wire_props::ComponentWireProps;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::time::timeout;

use crate::browser::{DescribeRequest, DescribedBox, DescribedPart, Region};

use super::component_lines;
use super::entries::{self, EntryLine};
use super::errors::ToolError;
use super::output::ToolOutput;
use super::render;
use super::schema::ToolName;
use super::set::{self, Context};
use super::view::{ChoiceError, RenderInput};

/// The limit of one description, the start of its browser included.
const DESCRIBE_LIMIT: Duration = Duration::from_secs(120);

/// The arguments of `describe_element`.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, expecting = "an object")]
struct DescribeInput {
    element: ElementInput,
}

/// The `ElementRef` of the call. Fields that the description does not name
/// are ignored, as the viewer ignores them.
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ElementInput {
    screen_path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    step_index: Option<usize>,
    viewport: Viewport,
    color_scheme: ColorScheme,
    owner: Option<OwnerInput>,
    path: Vec<u32>,
    tag: String,
    id: Option<String>,
    class_name: Option<String>,
    text: u32,
}

/// The owner region of the description.
#[derive(Debug, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum OwnerInput {
    Root,
    Instance { key: String, copy: u32 },
    Slot { key: String, copy: u32 },
}

/// The answer: one JSON object.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ElementAnswer<'a> {
    revision: u64,
    #[serde(rename = "match")]
    matched: &'a str,
    tag: &'a str,
    id: Option<&'a str>,
    class_name: Option<&'a str>,
    text: String,
    html: String,
    #[serde(rename = "box")]
    border_box: DescribedBox,
    styles: &'a BTreeMap<String, String>,
    component: Option<Holder<'a>>,
}

/// The instance region that holds the element.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Holder<'a> {
    key: &'a str,
    id: &'a str,
    path: &'a str,
    title: &'a str,
    source_path: &'a str,
    props: &'a ComponentWireProps,
}

/// Choose the view of the description, read the usage of that view, find the
/// element in the browser, and describe it with its holding instance.
pub(super) async fn describe(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let DescribeInput { element } = set::arguments(ToolName::DescribeElement, arguments)?;
    let origin = context.origin()?;
    let index = context.index(origin).await?;
    let listed = entries::entries(&index, None);
    let target = target(&listed, &element)?;
    let render = RenderInput {
        path: target.path().to_owned(),
        viewport: Some(element.viewport),
        color_scheme: Some(element.color_scheme),
        full_page: None,
    };
    let page = render::checked(context, origin, &render, &index).await?;
    let family = target.variant_of().unwrap_or(target.path());
    let file = context.detail(origin, family, target.path()).await?;
    let view = file
        .entries()
        .find(|entry| entry.path() == target.path())
        .and_then(|entry| {
            entry.views().find(|view| {
                view.color_scheme() == page.scheme
                    && (target.kind() != EntryKind::Screen || view.viewport() == element.viewport)
            })
        });
    let usage = view.map(|view| view.usage());
    let (instances, slots, ranges) = match &usage {
        Some(UsageRead::Ready {
            instances,
            slots,
            ranges,
        }) => (instances.as_slice(), slots.as_slice(), ranges.as_slice()),
        _ => (&[][..], &[][..], &[][..]),
    };
    let regions: Vec<Region> = ranges
        .iter()
        .map(|range| match &range.target {
            ComponentRangeTarget::Instance { instance_key } => Region {
                kind: "instance",
                key: Some(instance_key.clone()),
            },
            ComponentRangeTarget::Slot { slot_key } => Region {
                kind: "slot",
                key: Some(slot_key.clone()),
            },
            ComponentRangeTarget::Root => Region {
                kind: "root",
                key: None,
            },
        })
        .collect();
    let root = target.kind() == EntryKind::Component
        && regions.first().is_some_and(|region| region.kind == "root");
    let request = DescribeRequest {
        page,
        element: serde_json::to_value(&element).map_err(|source| ToolError::Encode { source })?,
        regions,
        root,
    };
    let described = {
        // The semaphore never closes, so each call gets its permit in turn.
        let _permit = context.pictures.acquire().await;
        match timeout(DESCRIBE_LIMIT, context.capture.describe(request)).await {
            Err(_) => return Err(ToolError::TimedOut),
            Ok(Err(source)) => return Err(ToolError::Capture { source }),
            Ok(Ok(described)) => described,
        }
    };
    let Some(found) = described else {
        return Err(ToolError::NoElement {
            path: element.screen_path,
        });
    };
    let held = found
        .region
        .and_then(|region| ranges.get(region))
        .and_then(|range| match &range.target {
            ComponentRangeTarget::Instance { instance_key } => Some(instance_key.as_str()),
            ComponentRangeTarget::Slot { slot_key } => slots
                .iter()
                .find(|slot| &slot.key == slot_key)
                .map(|slot| slot.instance_key.as_str()),
            ComponentRangeTarget::Root => None,
        });
    let component = held
        .and_then(|key| instances.iter().find(|instance| instance.record.key == key))
        .map(|instance| {
            let record = instance.record;
            let line = component_lines::component(&index, &record.component_id);
            Holder {
                key: &record.key,
                id: &record.id,
                path: line.path,
                title: line.title,
                source_path: line.source_path,
                props: &record.props,
            }
        });
    let answer = ElementAnswer {
        revision: index.revision,
        matched: &found.matched,
        tag: &found.tag,
        id: found.id.as_deref(),
        class_name: found.class_name.as_deref(),
        text: cut(&found.text, 500),
        html: cut(&found.html, 2000),
        border_box: found.border_box,
        styles: &found.styles,
        component,
    };
    let text = serde_json::to_string(&answer).map_err(|source| ToolError::Encode { source })?;
    let mut output = ToolOutput::text(text);
    context.append_rebuild_line(origin, &mut output).await;
    Ok(output)
}

/// The entry whose document shows the description: its own entry, or the
/// step screen of a use case.
fn target<'a, 'b>(
    listed: &'b [EntryLine<'a>],
    element: &ElementInput,
) -> Result<&'b EntryLine<'a>, ToolError> {
    let find = |path: &str| {
        listed
            .iter()
            .find(|entry| entry.path() == path)
            .ok_or_else(|| ToolError::Choice {
                source: ChoiceError::NoEntry { path: path.into() },
            })
    };
    let named = find(&element.screen_path)?;
    if named.kind() != EntryKind::UseCase {
        return Ok(named);
    }
    let steps = named.steps().unwrap_or(&[]);
    match element.step_index.and_then(|step| steps.get(step)) {
        Some(step) => find(step),
        None => Err(ToolError::NoStep {
            path: element.screen_path.clone(),
            step: element.step_index,
            steps: steps.iter().map(|step| (*step).to_owned()).collect(),
        }),
    }
}

/// The first `limit` characters of a part, with the mark of what it leaves out.
fn cut(part: &DescribedPart, limit: usize) -> String {
    if part.length <= limit {
        return part.value.clone();
    }
    format!("{} … {} more characters", part.value, part.length - limit)
}

#[cfg(test)]
#[path = "_tests_/describe_element_tests.rs"]
mod describe_element_tests;
