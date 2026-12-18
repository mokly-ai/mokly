//! Convert the typed transport into the shared Rust authoring input.

use std::collections::BTreeMap;

use mokly_catalogue::definition_provider::ProvidedDefinition;
use mokly_catalogue::input::{EntryInput, RemovedRationale};
use mokly_catalogue::render_sources::{
    EntryReference, ExcludedProp, IgnoredStoryParameter, ProvidedRendering, RenderMethod,
    RenderSource, StoryControlHint,
};
use mokly_model::axes::EntryKind;
use mokly_model::catalogue::{SourceLocation, UseCaseStep};
use mokly_model::fixed;
use mokly_sidecar::controls::StoryHints;
use mokly_sidecar::definition_metadata;
use mokly_sidecar::definitions::{Definition, IgnoredParameter, IgnoredParameterReason};

use crate::{definition_handle, transport_values};

pub(crate) fn location(definition: &Definition) -> SourceLocation {
    let (file, export) = definition_handle::split(&definition.handle);
    SourceLocation {
        path: definition
            .source_path
            .clone()
            .unwrap_or_else(|| file.into()),
        export: Some(export.into()),
        line: 1,
        column: 1,
    }
}

pub(crate) fn entry(definition: &Definition, kind: EntryKind, story: bool) -> ProvidedDefinition {
    let (exporting_file, _) = definition_handle::split(&definition.handle);
    let metadata = &definition.metadata;
    let mut rendering = ProvidedRendering::default();
    let method = if story {
        RenderMethod::Story
    } else {
        match kind {
            EntryKind::Screen => RenderMethod::Screen,
            EntryKind::Component => RenderMethod::Component,
            _ => RenderMethod::Page,
        }
    };
    let parent = RenderSource {
        handle: definition.handle.clone(),
        method,
        slots: BTreeMap::new(),
        stylesheets: definition.stylesheets.clone(),
    };
    rendering.entries.insert(String::new(), parent.clone());
    rendering.use_cases.insert(
        String::new(),
        definition.use_case_paths.iter().map(reference).collect(),
    );
    for key in definition.excluded_props.iter().flatten() {
        rendering.excluded_props.push(ExcludedProp {
            variant: None,
            key: key.clone(),
        });
    }
    if let Some(parameters) = &definition.ignored_parameters {
        rendering
            .ignored_parameters
            .insert(String::new(), ignored_parameters(parameters));
    }
    if let Some(hints) = &definition.arg_types {
        rendering.story_hints.insert(
            String::new(),
            hints
                .iter()
                .map(|(name, value)| (name.clone(), hint(value)))
                .collect(),
        );
    }
    let mut variants = Vec::new();
    let mut removed_rationale = RemovedRationale {
        entry: definition.removed_rationale == Some(true),
        ..RemovedRationale::default()
    };
    for (index, variant) in definition.variants.iter().enumerate() {
        let mut source = parent.clone();
        source.slots = variant.slots.clone();
        if story {
            source.handle = format!("{exporting_file}#{}", variant.slug);
        }
        rendering.entries.insert(variant.slug.clone(), source);
        rendering.use_cases.insert(
            variant.slug.clone(),
            variant
                .use_case_paths
                .iter()
                .flatten()
                .map(reference)
                .collect(),
        );
        for key in variant.excluded_props.iter().flatten() {
            rendering.excluded_props.push(ExcludedProp {
                variant: Some(variant.slug.clone()),
                key: key.clone(),
            });
        }
        if let Some(parameters) = &variant.ignored_parameters {
            rendering
                .ignored_parameters
                .insert(variant.slug.clone(), ignored_parameters(parameters));
        }
        let mut value = serde_json::to_value(variant)
            .expect("sidecar variants contain only JSON values and string-keyed maps");
        let object = value
            .as_object_mut()
            .expect("the sidecar variant struct serializes as a JSON object");
        object.remove("excludedProps");
        object.remove("ignoredParameters");
        object.remove("removedRationale");
        object.remove("useCasePaths");
        if kind != EntryKind::Component {
            object.remove("slots");
        }
        if variant.removed_rationale == Some(true) && kind == EntryKind::Screen {
            removed_rationale.variants.insert(index);
        }
        variants.push(value);
    }
    rendering.steps = definition
        .steps
        .iter()
        .map(|step| reference(&step.screen_path))
        .collect();
    let input = EntryInput {
        title: metadata.title.clone().unwrap_or_default(),
        description: metadata.description.clone().unwrap_or_default(),
        tags: metadata.tags.clone(),
        slug: metadata.slug.clone(),
        path: metadata.path.clone(),
        moved_from: metadata.moved_from.clone(),
        related_docs: metadata.related_docs.clone(),
        color_schemes: definition
            .color_schemes
            .as_ref()
            .map(|schemes| schemes.iter().map(transport_values::color_scheme).collect()),
        address: definition.address.clone(),
        use_case_paths: Vec::new(),
        prop_schema: definition.prop_schema.clone(),
        props: transport_values::props(&definition.props),
        variants,
        element: definition.element.clone(),
        slots: definition.slots.clone(),
        steps: definition
            .steps
            .iter()
            .map(|step| UseCaseStep {
                screen_path: String::new(),
                title: step.title.clone(),
                description: step.description.clone(),
            })
            .collect(),
        controls: definition.controls.as_ref().map(transport_values::controls),
        infer_component_schema: story,
        control_order: definition.control_order.clone(),
        removed_rationale,
    };
    ProvidedDefinition {
        exporting_file: exporting_file.into(),
        source: location(definition),
        kind,
        input,
        rendering,
        stories: BTreeMap::new(),
    }
}

fn ignored_parameters(parameters: &[IgnoredParameter]) -> Vec<IgnoredStoryParameter> {
    parameters
        .iter()
        .map(|parameter| IgnoredStoryParameter {
            path: parameter.path.clone(),
            reason: match parameter.reason {
                IgnoredParameterReason::NotAnObject => fixed!("not an object"),
                IgnoredParameterReason::NotABoolean => fixed!("not a boolean"),
                IgnoredParameterReason::UnknownField => fixed!("unknown field"),
                IgnoredParameterReason::UnknownColorScheme => fixed!("unknown colour scheme"),
                IgnoredParameterReason::UnknownViewport => fixed!("unknown viewport"),
            },
        })
        .collect()
}

fn reference(value: &definition_metadata::EntryReference) -> EntryReference {
    match value {
        definition_metadata::EntryReference::Path(path) => EntryReference::Path(path.clone()),
        definition_metadata::EntryReference::Definition { handle } => {
            EntryReference::Handle(handle.clone())
        }
    }
}

pub(crate) fn hint(value: &StoryHints) -> StoryControlHint {
    StoryControlHint {
        options: value.options.clone(),
        minimum: value.control.as_ref().and_then(|value| value.min.clone()),
        maximum: value.control.as_ref().and_then(|value| value.max.clone()),
        step: value.control.as_ref().and_then(|value| value.step.clone()),
        label: value.name.clone(),
        description: value.description.clone(),
    }
}
