//! Rewrite simple prints of declared props that need explicit lookup.

use std::ops::Range;

use mokly_model::prop_schema::PropSchema;

use crate::lexer::Tag;
use crate::schema_walk::{Step, children};
use crate::value_path::{expression, is_path, needs_explicit_lookup};

pub(super) fn prop_rewrite(
    source: &str,
    tag: &Tag,
    schema: &PropSchema,
    private: &str,
) -> Option<(String, Range<usize>)> {
    // A declared key can end with a whitespace-control character.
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
    Some((expression(path, private), start..start + path.len()))
}

pub(crate) fn explicit_prop_path(text: &str, schema: &PropSchema) -> bool {
    let path = text.trim_ascii();
    if !is_path(path) {
        return false;
    }
    let mut explicit = false;
    let mut current = vec![schema];
    for (index, part) in path.split('.').enumerate() {
        current = children(&current, Step::Key(part));
        let needs_lookup = if index == 0 {
            needs_explicit_lookup(part)
        } else {
            !is_attribute_name(part)
        };
        if needs_lookup {
            if current.is_empty() {
                return false;
            }
            explicit = true;
        }
    }
    explicit
}

/// MiniJinja's lexer accepts these identifiers after a dot.
fn is_attribute_name(key: &str) -> bool {
    let mut bytes = key.bytes();
    bytes
        .next()
        .is_some_and(|byte| byte.is_ascii_alphabetic() || byte == b'_')
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
}
