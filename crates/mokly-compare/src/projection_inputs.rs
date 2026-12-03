//! Compare only caller-owned props for accepted component counterparts.

use std::collections::BTreeMap;

use mokly_model::public_detail::{EntryDetailV4, InputChange, Workspace};
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner};

use crate::comparison_error::CompareResult;
use crate::comparison_types::{ComparisonResult, EntryClassification};
use crate::error::{InternalError, Result};
use crate::projection_context::Context;

/// Append the caller input changes of the paired views of one entry.
///
/// A view whose two sides have the same document bytes has no input change,
/// because the instance markers of those bytes carry each instance key and props
/// key. It skips the base usage read, which can compose the base document again.
pub(crate) fn append(
    path: &str,
    detail: &EntryDetailV4,
    workspace: &mut Workspace,
    classification: &EntryClassification,
    context: &Context<'_>,
    result: &ComparisonResult,
    before_usage: Option<&BTreeMap<String, CatalogueUsage>>,
) -> Result<()> {
    for document in &classification.documents {
        if document.same_document {
            continue;
        }
        let Some(route) = &document.before_route else {
            continue;
        };
        let Some(viewport) = document.key.viewport else {
            continue;
        };
        let Some(view) = detail.views.iter().find(|view| {
            view.viewport == viewport && view.color_scheme == document.key.color_scheme
        }) else {
            continue;
        };
        let CatalogueUsage::Ready {
            instances: after, ..
        } = &view.usage
        else {
            continue;
        };
        let previous;
        let usage = if let Some(usage) = before_usage {
            usage.get(route)
        } else {
            previous = result.before.comparison_usage(route).compare()?;
            previous.as_ref()
        }
        .ok_or_else(|| InternalError::MissingViewUsage {
            route: route.clone(),
        })?;
        let CatalogueUsage::Ready {
            instances: before, ..
        } = usage
        else {
            continue;
        };
        let inputs: BTreeMap<_, _> = before
            .iter()
            .map(|instance| (instance.key.as_str(), instance))
            .collect();
        for instance in after {
            if !matches!(instance.owner, ComponentInputOwner::Entry) {
                continue;
            }
            let Some(component) = context.counterparts.get(instance.component_id.as_str()) else {
                continue;
            };
            let Some(previous) = inputs.get(instance.key.as_str()) else {
                continue;
            };
            if previous.component_id.as_str() != *component
                || instance.props_key == previous.props_key
            {
                continue;
            }
            workspace.input_changes.push(InputChange {
                instance_id: instance.id.clone(),
                title: context
                    .metadata
                    .get(instance.component_id.as_str())
                    .map_or(instance.component_id.as_str(), |metadata| {
                        metadata.title.as_str()
                    })
                    .into(),
                viewport,
                color_scheme: view.color_scheme,
                variant_path: context
                    .metadata
                    .get(path)
                    .and_then(|metadata| metadata.variant_of.as_ref())
                    .map(|_| path.to_owned()),
                before: previous.props.clone(),
                after: instance.props.clone(),
            });
        }
    }
    Ok(())
}
