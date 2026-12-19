//! Validate HTML templates, literal links, and markup placement across template blocks.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::catalogue::EntryContent;
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;

use crate::diagnostic::Issue;
use crate::preparation::PreparedCatalogue;
use crate::prepare_sources::SlotOrigins;
use crate::template_role::TemplateRole;
use crate::template_types::Template;
use crate::{links, registry, templates};

pub(crate) use self::component_references::ComponentReferences;
pub(crate) use self::parent_branches::ParentBranches;

mod component_references;
mod parent_branches;

pub(crate) fn validate(
    prepared: &mut PreparedCatalogue,
    failed: &BTreeSet<String>,
    markdown_targets: &BTreeMap<String, Vec<links::Target>>,
    slot_origins: &SlotOrigins,
) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut references = ComponentReferences::default();
    let mut component_edges = BTreeMap::new();
    let mut engine = Engine::new();
    for entry in &prepared.model.entries {
        if failed.contains(&entry.metadata.path) {
            continue;
        }
        if entry.metadata.variant_of.is_some() {
            continue;
        }
        let parent = &entry.metadata.path;
        if let Some(template) = prepared.templates.get(parent) {
            let empty = PropSchema::default();
            let (schema, slots) = match &entry.content {
                EntryContent::Screen { visual, .. } => (&visual.prop_schema, None),
                EntryContent::Component { visual, slots, .. } => {
                    (&visual.prop_schema, Some(slots.as_slice()))
                }
                _ => (&empty, None),
            };
            let role = TemplateRole::EntryBody {
                path: parent,
                slots,
            };
            let result = templates::validate(
                &mut engine,
                &template.source_path,
                template,
                schema,
                role,
                &prepared.elements,
                failed,
            );
            let components = result.components;
            if result.computed_tag_name {
                references
                    .computed_tag_names
                    .insert(template.source_path.clone());
            }
            issues.extend(result.issues);
            prepared.warnings.extend(result.warnings);
            issues.extend(links::issues(&result.links, entry, &prepared.model.entries));
            if let EntryContent::Component { .. } = &entry.content {
                for variant in prepared
                    .model
                    .entries
                    .iter()
                    .filter(|variant| variant.metadata.variant_of.as_deref() == Some(parent))
                {
                    let EntryContent::Component { visual, slots, .. } = &variant.content else {
                        continue;
                    };
                    for (name, saved) in prepared
                        .slot_fragments
                        .get(&variant.metadata.path)
                        .into_iter()
                        .flat_map(|fragments| fragments.iter())
                    {
                        let slot_template = Template {
                            source_path: variant.metadata.source.path.clone(),
                            source: saved.body.clone(),
                            body: saved.body.clone(),
                            body_offset: 0,
                            page: false,
                        };
                        let template_name = saved.template_name(&variant.metadata.path, name);
                        let role = TemplateRole::SavedSlot {
                            parent,
                            slots: slots.as_slice(),
                            source: &saved.source,
                            authored: &template.source,
                            scalar: slot_origins
                                .get(&variant.metadata.path)
                                .and_then(|slots| slots.get(name))
                                .copied(),
                        };
                        let result = templates::validate(
                            &mut engine,
                            &template_name,
                            &slot_template,
                            &visual.prop_schema,
                            role,
                            &prepared.elements,
                            failed,
                        );
                        references
                            .saved_slots
                            .entry(variant.metadata.path.clone())
                            .or_default()
                            .insert(name.clone(), result.components);
                        if result.computed_tag_name {
                            references.computed_tag_names.insert(template_name.clone());
                        }
                        issues.extend(result.issues);
                        prepared.warnings.extend(result.warnings);
                        issues.extend(links::issues(
                            &result.links,
                            variant,
                            &prepared.model.entries,
                        ));
                        tracing::debug!(slot = name, path = %variant.metadata.path, "validated saved variant slot");
                    }
                }
                component_edges.insert(parent.clone(), components);
            } else {
                references.bodies.insert(parent.clone(), components);
            }
        }
        if let Some(targets) = markdown_targets.get(&entry.metadata.source.path) {
            issues.extend(links::issues(targets, entry, &prepared.model.entries));
        }
    }
    issues.extend(registry::cycles(&component_edges, &prepared.model.entries));
    references.bodies.append(&mut component_edges);
    prepared.inventory.component_references = Some(Arc::new(references));
    prepared.inventory.template_engine = Some(Arc::new(engine));
    issues
}
