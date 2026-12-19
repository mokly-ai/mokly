//! Rewrite simple prints of declared props that need explicit lookup.

use std::ops::Range;

use mokly_model::prop_schema::PropSchema;

use crate::lexer::Tag;
use crate::value_path::{is_prop_name, needs_explicit_lookup};

pub(super) fn prop_rewrite(
    source: &str,
    tag: &Tag,
    schema: &PropSchema,
    private: &str,
) -> Option<(String, Range<usize>)> {
    // A declared name ending in a hyphen can look like a whitespace-control marker.
    let end = tag.source.end - 2;
    let mut range = tag.content.start..end;
    if !explicit_prop_path(&source[range.clone()], schema) {
        range = tag.content.clone();
        if !explicit_prop_path(&source[range.clone()], schema) {
            return None;
        }
    }
    let text = &source[range.clone()];
    let path = text.trim_ascii();
    let start = range.start + text.len() - text.trim_ascii_start().len();
    let mut expression = format!("{private}.props");
    for part in path.split('.') {
        expression.push_str("[\"");
        expression.push_str(part);
        expression.push_str("\"]");
    }
    Some((expression, start..start + path.len()))
}

fn explicit_prop_path(text: &str, schema: &PropSchema) -> bool {
    let mut explicit = false;
    let mut current = Some(schema);
    for (index, part) in text.trim_ascii().split('.').enumerate() {
        if !is_prop_name(part) {
            return false;
        }
        current = current.and_then(|schema| schema.properties.as_ref()?.get(part));
        if part.contains('-') {
            if current.is_none() {
                return false;
            }
            explicit = true;
        } else if index == 0 && current.is_some() {
            explicit = needs_explicit_lookup(part);
        }
    }
    explicit
}
