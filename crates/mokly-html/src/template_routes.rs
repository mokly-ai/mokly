//! Plan HTML routing inputs with the same rendered props as composition.

use std::collections::BTreeSet;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::template_types::{RegisteredElement, TagName};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::data::Props;
use mokly_model::material::props_key;

use crate::context::Context;
use crate::tree::{self, Node};
use crate::{component_props, parse, relative_links, root_inputs, source_locations};

/// Logical targets and whether the document can use other routes as well.
#[derive(Default)]
pub struct TemplateRoutes {
    /// Requested paths before alias and use-case resolution.
    pub targets: BTreeSet<String>,
    /// Whether planning must include the complete routing table.
    pub opaque: bool,
}

/// Find routing inputs common to every view of an entry.
pub fn inputs(
    catalogue: &PreparedCatalogue,
    entry: &ModelEntry,
    components: &BTreeSet<String>,
) -> TemplateRoutes {
    let parent = root_inputs::parent(entry);
    let root = catalogue.templates.get_key_value(parent);
    let opaque = !matches!(entry.content, EntryContent::Document { .. })
        && (root.is_none()
            || components
                .iter()
                .any(|path| !catalogue.templates.contains_key(path)));
    let mut scan = Scan {
        catalogue,
        output: TemplateRoutes {
            opaque,
            ..Default::default()
        },
        pending: Vec::new(),
        unresolved: false,
    };
    let Ok(mut context) = root_inputs::context(catalogue, entry) else {
        return scan.output;
    };
    let mut seen = BTreeSet::new();
    if let Some((path, template)) = root {
        match source_locations::render_template(catalogue, template, &mut context) {
            Ok(nodes) => {
                seen.insert((path.as_str(), props_key(&context.props)));
                scan.rendered(&nodes, &context);
            }
            Err(_) => {
                scan.unresolved = true;
                scan.links(&parse::html(template.html()), &context.link_base);
            }
        }
    }
    if let Some(slots) = catalogue.slot_fragments.get(&entry.metadata.path) {
        for (name, slot) in slots {
            let rendered = matches!(entry.content, EntryContent::Component { .. })
                .then(|| {
                    source_locations::render_slot(catalogue, entry, slot, name, &mut context).ok()
                })
                .flatten();
            if let Some(nodes) = rendered {
                scan.rendered(&nodes, &context);
            } else {
                scan.unresolved |= !components.is_empty();
                scan.links(&parse::html(slot.html()), &context.link_base);
            }
        }
    }
    scan.nested(context, seen);
    if scan.unresolved {
        scan.authored_components(components);
    }
    scan.output
}

struct Scan<'a> {
    catalogue: &'a PreparedCatalogue,
    output: TemplateRoutes,
    pending: Vec<Visit<'a>>,
    unresolved: bool,
}

enum Visit<'a> {
    Enter(&'a RegisteredElement, Props),
    Leave(&'a str),
}

impl<'a> Scan<'a> {
    fn rendered(&mut self, nodes: &[Node], context: &Context) {
        self.links(nodes, &context.link_base);
        for node in tree::walk(nodes) {
            let Node::Element(element) = node else {
                continue;
            };
            let Some(component) = TagName::new(&element.name, true)
                .component(|name| self.catalogue.elements.get(name))
            else {
                continue;
            };
            if !self.catalogue.templates.contains_key(&component.path) {
                self.output.opaque = true;
            } else {
                match component_props::invocation(element, component, context) {
                    Ok(props) => self.pending.push(Visit::Enter(component, props)),
                    Err(_) => self.unresolved = true,
                }
            }
        }
    }

    fn nested(&mut self, mut context: Context, mut seen: BTreeSet<(&'a str, String)>) {
        let mut active = BTreeSet::new();
        while let Some(visit) = self.pending.pop() {
            let (component, props) = match visit {
                Visit::Enter(component, props) => (component, props),
                Visit::Leave(path) => {
                    active.remove(path);
                    continue;
                }
            };
            let path = component.path.as_str();
            if active.contains(path) {
                self.unresolved = true;
                continue;
            }
            if !seen.insert((path, props_key(&props))) {
                continue;
            }
            active.insert(path);
            self.pending.push(Visit::Leave(path));
            let template = &self.catalogue.templates[path];
            context.props = props;
            context.schema.clone_from(&component.prop_schema);
            context.link_base.clone_from(&component.link_base);
            match source_locations::render_template(self.catalogue, template, &mut context) {
                Ok(nodes) => self.rendered(&nodes, &context),
                Err(_) => self.unresolved = true,
            }
        }
    }

    fn authored_components(&mut self, components: &BTreeSet<String>) {
        for path in components {
            let Some(template) = self.catalogue.templates.get(path) else {
                continue;
            };
            let base = self
                .catalogue
                .model
                .entries
                .iter()
                .find(|entry| entry.metadata.path == *path)
                .map_or_else(String::new, |entry| relative_links::base(&entry.metadata));
            self.links(&parse::html(template.html()), &base);
        }
    }

    fn links(&mut self, nodes: &[Node], base: &str) {
        for node in tree::walk(nodes) {
            if let Node::Element(element) = node {
                for attribute in &element.attributes {
                    if matches!(attribute.name.as_str(), "href" | "data-nav-href" | "to")
                        && attribute.value.contains("{{")
                    {
                        self.output.opaque = true;
                        continue;
                    }
                    if let Some(value) =
                        relative_links::logical_value(&attribute.name, &attribute.value)
                    {
                        let path = value.split('#').next().unwrap_or(value);
                        self.output
                            .targets
                            .extend(relative_links::rebased(path, base));
                    }
                }
            }
        }
    }
}
