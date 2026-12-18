//! Carry verified handle occurrences through HTML5 tree construction.

use mokly_catalogue::template_render::{HandleTable, HandleValue};

/// The HTML tokenizer replaces nulls in attributes, including character references.
/// Only the tree sink can add this prefix after checking the rendered value and offset.
pub(crate) fn mark(handles: &HandleTable, value: &str, start: usize) -> Option<String> {
    handles.resolve(value, start)?;
    Some(format!("\0{start}\0{value}"))
}

pub(crate) fn is_marked(value: &str) -> bool {
    value.starts_with('\0')
}

pub(crate) fn resolve<'a>(
    handles: Option<&'a HandleTable>,
    value: &str,
) -> Option<&'a HandleValue> {
    let (start, value) = value.strip_prefix('\0')?.split_once('\0')?;
    handles?.resolve(value, start.parse().ok()?)
}
