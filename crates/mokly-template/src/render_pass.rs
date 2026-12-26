//! Choose rendered HTML forms before the text is passed to a parse.

use std::ops::Range;

use minijinja::ErrorKind;

use crate::error::TemplateError;
use crate::format::{decode_references, escape_raw_text};
use crate::html_layout::{HtmlLayout, TextMode};
use crate::render_choices::{Choices, DeferredHandle};
use crate::rendered::{HandleTable, OutputSpan, SpanKind};

struct Edit {
    range: Range<usize>,
    text: String,
    handle: Option<DeferredHandle>,
    kind: SpanKind,
}

pub(crate) fn unmark_tag_starts(text: &mut String, spans: &mut Vec<OutputSpan>, marker: &str) {
    let edits: Vec<_> = text
        .match_indices(marker)
        .map(|(start, marker)| {
            let end = start + marker.len();
            let opener = text.as_bytes().get(end) == Some(&b'<');
            Edit {
                range: start..end + usize::from(opener),
                text: if opener { "<".into() } else { String::new() },
                handle: None,
                kind: SpanKind::ComputedTag,
            }
        })
        .collect();
    if !edits.is_empty() {
        apply_edits(text, spans, edits);
    }
}

/// Resolve lowered output using the text modes and start tags of this render.
pub(crate) fn finish(
    text: &mut String,
    spans: &mut Vec<OutputSpan>,
    scan: fn(&str) -> HtmlLayout,
    choices: Option<&Choices>,
) -> Result<HandleTable, TemplateError> {
    let occurrences = choices.map_or_else(Vec::new, |choices| choices.occurrences(text));
    if occurrences.is_empty() && !might_have_raw_text(text) {
        return Ok(HandleTable::default());
    }
    let layout = scan(text);
    let mut alternate_edits = Vec::with_capacity(occurrences.len());
    for occurrence in occurrences {
        let start = occurrence.range.start;
        let in_markup = occurrence.in_tag && contains(&layout.start_tags, &occurrence.range);
        let replacement = if in_markup {
            occurrence.markup.map_err(|source| {
                let offset = Some(occurrence.offset);
                if source.kind() == ErrorKind::OutOfFuel {
                    TemplateError::Fuel { offset, source }
                } else {
                    TemplateError::Props { offset, source }
                }
            })?
        } else if is_raw(&layout, start) {
            occurrence.raw
        } else {
            occurrence.normal
        };
        alternate_edits.push(Edit {
            range: occurrence.range,
            text: replacement,
            handle: in_markup.then_some(occurrence.handle).flatten(),
            kind: SpanKind::Expression,
        });
    }
    alternate_edits.sort_unstable_by_key(|edit| edit.range.start);
    let mut prints = Vec::new();
    for span in spans.iter().filter(|span| {
        !span.is_raw() && !span.output.is_empty() && is_raw(&layout, span.output.start)
    }) {
        let first = alternate_edits.partition_point(|edit| edit.range.end <= span.output.start);
        let end = alternate_edits.partition_point(|edit| edit.range.start < span.output.end);
        let overlapping = &alternate_edits[first..end];
        if overlapping
            .first()
            .is_some_and(|edit| edit.range.start < span.output.start)
            || overlapping
                .last()
                .is_some_and(|edit| edit.range.end > span.output.end)
        {
            continue;
        }
        let mut raw = String::new();
        let mut cursor = span.output.start;
        for edit in overlapping {
            raw.push_str(&escape_raw_text(&decode_references(
                &text[cursor..edit.range.start],
            )));
            raw.push_str(&edit.text);
            cursor = edit.range.end;
        }
        raw.push_str(&escape_raw_text(&decode_references(
            &text[cursor..span.output.end],
        )));
        if raw != text[span.output.clone()] {
            prints.push(Edit {
                range: span.output.clone(),
                text: raw,
                handle: None,
                kind: SpanKind::Expression,
            });
        }
    }
    let mut edits: Vec<_> = alternate_edits
        .into_iter()
        .filter(|edit| {
            let index = prints.partition_point(|print| print.range.end <= edit.range.start);
            prints
                .get(index)
                .is_none_or(|print| print.range.start > edit.range.start)
        })
        .collect();
    edits.extend(prints);
    edits.sort_unstable_by_key(|edit| edit.range.start);
    Ok(if edits.is_empty() {
        HandleTable::default()
    } else {
        apply_edits(text, spans, edits)
    })
}

fn contains(ranges: &[Range<usize>], range: &Range<usize>) -> bool {
    let index = ranges.partition_point(|tag| tag.end <= range.start);
    ranges
        .get(index)
        .is_some_and(|tag| tag.start <= range.start && tag.end >= range.end)
}

fn is_raw(layout: &HtmlLayout, offset: usize) -> bool {
    let index = layout
        .text_elements
        .partition_point(|element| element.text_end <= offset);
    layout
        .text_elements
        .get(index)
        .is_some_and(|element| element.mode != TextMode::Rcdata && element.opening.end <= offset)
}

fn might_have_raw_text(text: &str) -> bool {
    text.match_indices('<').any(|(start, _)| {
        let tail = &text.as_bytes()[start + 1..];
        let length = tail
            .iter()
            .take(10)
            .take_while(|byte| byte.is_ascii_alphabetic())
            .count();
        matches!(
            TextMode::for_html_element(&tail[..length]),
            Some(TextMode::Raw | TextMode::Plaintext)
        )
    })
}

fn apply_edits(text: &mut String, spans: &mut Vec<OutputSpan>, edits: Vec<Edit>) -> HandleTable {
    let mut replacement = String::with_capacity(text.len());
    let mut remapped = Vec::with_capacity(spans.len());
    let mut cursor = 0;
    let mut index = 0;
    let mut handles = HandleTable::default();
    for edit in edits {
        if edit.range.start < cursor {
            continue;
        }
        let start = edit.range.start;
        copy_pieces(
            text,
            spans,
            cursor..start,
            &mut index,
            &mut replacement,
            &mut remapped,
        );
        let offset = replacement.len();
        if let Some(handle) = edit.handle {
            handles.record(
                offset + handle.start,
                handle.token,
                handle.path,
                handle.value,
            );
        }
        replacement.push_str(&edit.text);
        if !edit.text.is_empty() {
            let source = spans.get(index).map_or(0..0, |span| {
                if span.is_raw() {
                    let first = span.source.start + start.saturating_sub(span.output.start);
                    first..first
                } else {
                    span.source.clone()
                }
            });
            remapped.push(OutputSpan {
                output: offset..replacement.len(),
                source,
                kind: edit.kind,
            });
        }
        cursor = edit.range.end;
    }
    copy_pieces(
        text,
        spans,
        cursor..text.len(),
        &mut index,
        &mut replacement,
        &mut remapped,
    );
    *text = replacement;
    *spans = remapped;
    handles
}

fn copy_pieces(
    text: &str,
    spans: &[OutputSpan],
    range: Range<usize>,
    index: &mut usize,
    output: &mut String,
    mapped: &mut Vec<OutputSpan>,
) {
    let offset = output.len();
    output.push_str(&text[range.clone()]);
    while let Some(span) = spans.get(*index) {
        if span.output.start >= range.end {
            break;
        }
        let start = span.output.start.max(range.start);
        let end = span.output.end.min(range.end);
        if start < end {
            let mut piece = span.clone();
            if span.is_raw() {
                let source = span.source.start + start - span.output.start;
                piece.source = source..source + end - start;
                if start != span.output.start {
                    piece.kind = SpanKind::Raw;
                }
            }
            piece.output = offset + start - range.start..offset + end - range.start;
            mapped.push(piece);
        }
        if span.output.end > range.end {
            break;
        }
        *index += 1;
    }
}
