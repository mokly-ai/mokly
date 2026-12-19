//! Validate static logical targets before rendering resolves document fragments.

use mokly_model::catalogue::{ModelEntry, SourceLocation};
use mokly_template::markup::MarkupView;
use pulldown_cmark::{Event, Parser, Tag};

use crate::diagnostic::Issue;
use crate::html_tokens::{self, Token};
use crate::locations::at;
use crate::relationships;
use crate::template_role::TemplateRole;
use crate::template_types::{ElementRegistry, Template};

/// A logical destination and its coordinate in authored source.
pub(crate) struct Target {
    value: String,
    location: SourceLocation,
}

/// Capture literal links and map their attributes back to the authored source.
pub(crate) fn html(
    template: &Template,
    view: &MarkupView<'_>,
    role: TemplateRole<'_>,
    registry: &ElementRegistry,
) -> Vec<Target> {
    let mut targets = Vec::new();
    for parsed in html_tokens::parse(template.derived_html(view.text())) {
        let Token::StartTag(tag) = parsed.token else {
            continue;
        };
        let element = String::from_utf8_lossy(&tag.name);
        let tag_name = view.tag_name(tag.span.start + 1, &element, tag.name.len());
        let supports_to = tag_name.is_literal()
            && (matches!(tag.name.as_slice(), b"a" | b"button" | b"div" | b"span")
                || tag_name.component(|name| registry.get(name)).is_some());
        for (name, value) in &tag.attributes {
            let span = value.source_map.span;
            let name_start = value.span.start;
            if !view.is_literal(name_start..name_start + name.len())
                || !view.is_literal(span.start..span.end)
            {
                continue;
            }
            let text = String::from_utf8_lossy(&value.value);
            let target = match name.as_slice() {
                b"href" => text.strip_prefix("mock:"),
                b"to" if supports_to => Some(text.as_ref()),
                _ => None,
            };
            if let Some(target) =
                target.filter(|target| !target.contains("{{") && !target.starts_with('$'))
            {
                targets.push(Target {
                    value: target.into(),
                    location: role.compile_location(template, view.authored_offset(name_start)),
                });
            }
        }
    }
    targets
}

/// Capture link offsets while the original Markdown source is available.
pub(crate) fn markdown(source: &str, body_offset: usize, path: &str) -> Vec<Target> {
    let mut targets = Vec::new();
    for (event, range) in Parser::new(&source[body_offset..]).into_offset_iter() {
        if let Event::Start(Tag::Link { dest_url, .. } | Tag::Image { dest_url, .. }) = event
            && let Some(target) = dest_url.strip_prefix("mock:")
        {
            targets.push(Target {
                value: target.into(),
                location: at(path, source, body_offset + range.start),
            });
        }
    }
    targets
}

/// Resolve captured targets after the complete entry inventory is prepared.
pub(crate) fn issues(targets: &[Target], entry: &ModelEntry, entries: &[ModelEntry]) -> Vec<Issue> {
    targets
        .iter()
        .filter_map(|target| {
            relationships::link(&target.value, &entry.metadata, entries)
                .map(|issue| issue.at(target.location.clone()))
        })
        .collect()
}
