//! Which elements host a declarative shadow root, and which of their children stay with it.

use std::ops::RangeInclusive;

use crate::html_arena::{Entry, Handle};
use crate::normalization;
use crate::tree::Node;

/// Whether the HTML standard lets this built-in element host a shadow root.
/// Custom elements can also be hosts, but the parser never moves their children away.
/// The parser attaches a template only to an HTML element, so the name is enough.
pub(crate) fn accepts(name: &str) -> bool {
    matches!(
        name,
        "article"
            | "aside"
            | "blockquote"
            | "body"
            | "div"
            | "footer"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "header"
            | "main"
            | "nav"
            | "p"
            | "section"
            | "span"
    )
}

/// The children from the first to the last that stays on a shadow host: its shadow template, and
/// the repair markers of each region around it that holds no other content than white space.
pub(crate) fn kept_range(
    entries: &[Entry],
    children: &[Handle],
    shadow_root: Option<usize>,
) -> Option<RangeInclusive<usize>> {
    let shadow_root = shadow_root?;
    let template = children
        .iter()
        .position(|child| child.index == shadow_root)?;
    let children = children.iter().enumerate();
    let starts = enclosing_markers(entries, children.clone().take(template).rev(), true);
    let ends = enclosing_markers(entries, children.skip(template + 1), false);
    let region = starts
        .iter()
        .zip(&ends)
        .take_while(|((_, start), (_, end))| start == end)
        .last();
    Some(
        region.map_or(template..=template, |((first, _), (last, _))| {
            *first..=*last
        }),
    )
}

/// The markers on one side of the shadow template whose regions can hold it, up to the first
/// other content. An empty region beside the template closes before it, so it does not count.
fn enclosing_markers<'a>(
    entries: &'a [Entry],
    children: impl Iterator<Item = (usize, &'a Handle)>,
    opening: bool,
) -> Vec<(usize, &'a str)> {
    let mut found = Vec::new();
    let mut empty = 0_usize;
    for (index, child) in children {
        let node = entries[child.index].node.as_ref();
        if matches!(node, Some(Node::Text(text)) if text.trim_ascii().is_empty()) {
            continue;
        }
        let Some((id, start)) = node.and_then(normalization::marker) else {
            break;
        };
        if start != opening {
            empty += 1;
        } else if empty > 0 {
            empty -= 1;
        } else {
            found.push((index, id));
        }
    }
    found
}
