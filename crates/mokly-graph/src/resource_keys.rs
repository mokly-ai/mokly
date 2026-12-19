//! Hash statically reachable authored resources before a document render.

use std::collections::{BTreeSet, VecDeque};
use std::iter;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_html::parse;
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::data::{DataValue, Props};
use mokly_model::namespace;
use pulldown_cmark::{Event, Parser, Tag};

use crate::{references, template_inputs};

pub(crate) fn seeds(
    catalogue: &PreparedCatalogue,
    entry: &ModelEntry,
    route: &str,
    components: &BTreeSet<String>,
) -> VecDeque<(String, String)> {
    let mut queue = VecDeque::new();
    let source = namespace::generated(route);
    let parent = entry
        .metadata
        .variant_of
        .as_ref()
        .unwrap_or(&entry.metadata.path);
    for path in iter::once(parent).chain(components) {
        if let Some(template) = catalogue.templates.get(path) {
            let rendered = (path == parent)
                .then(|| template_inputs::entry_body(catalogue, entry, template))
                .flatten();
            let body = rendered
                .as_ref()
                .map_or(template.body.as_str(), |body| &body.text);
            for reference in references::collect(&parse::html(template.derived_html(body))) {
                queue.push_back((source.clone(), reference.url));
            }
        }
    }
    if let Some(slots) = catalogue.slot_fragments.get(&entry.metadata.path) {
        for (name, slot) in slots {
            let rendered = template_inputs::saved_slot(catalogue, entry, name, slot);
            let body = rendered
                .as_ref()
                .map_or(slot.body.as_str(), |body| &body.text);
            for reference in references::collect(&parse::html(slot.derived_html(body))) {
                queue.push_back((source.clone(), reference.url));
            }
        }
    }
    if let EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } =
        &entry.content
    {
        for text in strings(&visual.props) {
            queue.push_back((source.clone(), text));
        }
    }
    if let Some(body) = catalogue.documents.get(&entry.metadata.path) {
        for event in Parser::new(body) {
            if let Event::Start(Tag::Link { dest_url, .. } | Tag::Image { dest_url, .. }) = event {
                queue.push_back((
                    format!("static/{}", entry.metadata.source.path),
                    dest_url.into_string(),
                ));
            }
        }
    }
    queue
}

fn strings(props: &Props) -> Vec<String> {
    let mut output = Vec::new();
    let mut queue: Vec<_> = props.values().collect();
    while let Some(value) = queue.pop() {
        match value {
            DataValue::String(value) => output.push(value.clone()),
            DataValue::Object(props) => queue.extend(props.values()),
            DataValue::Array(values) => queue.extend(values),
            _ => {}
        }
    }
    output
}
