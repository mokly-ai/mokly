//! Authored source positions of the rendered body text.

use std::collections::BTreeSet;
use std::ops::Range;
use std::sync::Arc;

use minijinja::OutputSpanKind;
use mokly_model::data::DataValue;

use crate::dropped_ranges::DroppedRanges;
use crate::source_map::SourceMap;

/// What contributed the rendered bytes.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SpanKind {
    /// Literal bytes copied from the source.
    Raw,
    /// Literal bytes that continue the preceding span across bytes the lexer dropped.
    JoinedRaw,
    /// Text written by template evaluation.
    Expression,
    /// The opening delimiter of a tag whose name a capture computed.
    ComputedTag,
}

/// One run of rendered bytes and the authored bytes that produced it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OutputSpan {
    /// Byte range in the rendered text.
    pub output: Range<usize>,
    /// Byte range in the authored body.
    pub source: Range<usize>,
    /// How the output maps to the authored body.
    pub kind: SpanKind,
}

impl OutputSpan {
    /// Whether the output consists of literal bytes copied from the body.
    pub fn is_raw(&self) -> bool {
        matches!(self.kind, SpanKind::Raw | SpanKind::JoinedRaw)
    }

    pub(crate) fn join_dropped(spans: &mut [Self], dropped: &DroppedRanges) {
        for index in 1..spans.len() {
            let (before, after) = spans.split_at_mut(index);
            let previous = &before[index - 1];
            let next = &mut after[0];
            if previous.is_raw()
                && next.is_raw()
                && previous.output.end == next.output.start
                && previous.source.end <= next.source.start
                && dropped.covers(previous.source.end..next.source.start)
            {
                next.kind = SpanKind::JoinedRaw;
            }
        }
    }

    pub(crate) fn append_minijinja(
        spans: &mut Vec<Self>,
        span: &minijinja::OutputSpan,
        map: &SourceMap,
    ) {
        let output = span.output_range();
        let source = span.source_range();
        if span.kind() == OutputSpanKind::Raw {
            spans.extend(
                map.raw_pieces(source.clone())
                    .map(|(lowered, authored, copied)| {
                        let start = output.start + lowered.start - source.start;
                        Self {
                            output: start..start + lowered.len(),
                            source: authored,
                            kind: if copied {
                                SpanKind::Raw
                            } else {
                                SpanKind::Expression
                            },
                        }
                    }),
            );
        } else {
            spans.push(Self {
                output,
                source: map.expression_range(source),
                kind: SpanKind::Expression,
            });
        }
    }
}

/// The text and locations to pass to the HTML parser.
#[derive(Debug, Default)]
pub struct RenderedBody {
    /// Rendered HTML text.
    pub text: String,
    /// Non-overlapping spans in output order.
    pub spans: Vec<OutputSpan>,
    /// Results for the value handles written during this render.
    pub handles: HandleTable,
    /// Literal custom tag names from the authored capture bodies.
    pub captured_tag_names: Option<Arc<BTreeSet<String>>>,
}

/// The result carried by a value handle.
#[derive(Debug, PartialEq)]
pub enum HandleValue {
    /// Pass the value to the component.
    Prop(DataValue),
    /// Omit the component attribute.
    OmitAttribute,
    /// Keep the element for `true` and remove it for `false`.
    Condition(bool),
    /// A value path failed in a region that can render as text or markup.
    DeferredError {
        /// Authored byte offset of the value path's attribute.
        offset: usize,
        /// The value-path error to report if composition reads this attribute.
        reason: String,
    },
}

/// Value handles issued in one rendered body.
#[derive(Debug, Default)]
pub struct HandleTable {
    entries: Vec<HandleEntry>,
}

#[derive(Debug)]
struct HandleEntry {
    start: usize,
    token: String,
    path: String,
    value: Arc<HandleValue>,
}

impl HandleTable {
    /// The verified occurrences that affect parsing, in output byte order.
    pub fn sites(&self) -> impl ExactSizeIterator<Item = (usize, &str)> + '_ {
        self.sites_with_paths()
            .map(|(start, token, _)| (start, token))
    }

    /// The verified token sites and the attribute text that the parser restores.
    pub fn sites_with_paths(&self) -> impl ExactSizeIterator<Item = (usize, &str, &str)> + '_ {
        self.entries
            .iter()
            .map(|entry| (entry.start, entry.token.as_str(), entry.path.as_str()))
    }

    /// Authored attribute offsets that can report a deferred value-path error.
    pub fn deferred_offsets(&self) -> impl Iterator<Item = usize> + '_ {
        self.entries
            .iter()
            .filter_map(|entry| match entry.value.as_ref() {
                HandleValue::DeferredError { offset, .. } => Some(*offset),
                _ => None,
            })
    }

    /// The authored value path of a verified handle at the given rendered byte offset.
    pub fn authored_path(&self, value: &str, value_start: usize) -> Option<&str> {
        self.entry(value, value_start)
            .map(|entry| entry.path.as_str())
    }

    /// Resolve a decoded whole attribute value at the rendered offset of its first byte.
    /// The offset must refer to the value in the text returned with this table.
    pub fn resolve(&self, value: &str, value_start: usize) -> Option<&HandleValue> {
        self.entry(value, value_start)
            .map(|entry| entry.value.as_ref())
    }

    fn entry(&self, value: &str, value_start: usize) -> Option<&HandleEntry> {
        let index = self
            .entries
            .binary_search_by_key(&value_start, |entry| entry.start)
            .ok()?;
        let entry = self.entries.get(index)?;
        (entry.token == value).then_some(entry)
    }

    pub(crate) fn record(
        &mut self,
        start: usize,
        token: String,
        path: String,
        value: Arc<HandleValue>,
    ) {
        self.entries.push(HandleEntry {
            start,
            token,
            path,
            value,
        });
    }

    pub(crate) fn append(&mut self, other: Self) {
        if !other.entries.is_empty() {
            self.entries.extend(other.entries);
            self.entries.sort_unstable_by_key(|entry| entry.start);
        }
    }
}

impl RenderedBody {
    /// Map a rendered byte to the corresponding authored byte or expression start.
    pub fn source_offset(&self, output_offset: usize) -> Option<usize> {
        let index = self
            .spans
            .partition_point(|span| span.output.end <= output_offset);
        let span = self
            .spans
            .get(index)
            .filter(|span| span.output.contains(&output_offset))?;
        let offset = match span.kind {
            SpanKind::Raw | SpanKind::JoinedRaw => output_offset - span.output.start,
            SpanKind::Expression | SpanKind::ComputedTag => 0,
        };
        Some(span.source.start + offset)
    }

    /// Whether the name bytes are literal or match an unmarked authored capture name.
    pub fn is_literal_tag(&self, name: &str, output: Range<usize>) -> bool {
        let end = output.end + 1;
        if self.is_literal(output.start..end) {
            return true;
        }
        let index = self
            .spans
            .partition_point(|span| span.output.end <= output.start);
        self.spans.get(index).is_some_and(|span| {
            span.kind == SpanKind::Expression
                && span.output.start <= output.start
                && span.output.end >= end
        }) && self
            .captured_tag_names
            .as_ref()
            .is_some_and(|names| names.contains(name))
    }

    /// Whether the output range contains an uninterrupted run of authored text.
    pub fn is_literal(&self, output: Range<usize>) -> bool {
        let index = self
            .spans
            .partition_point(|span| span.output.end <= output.start);
        let Some(first) = self.spans.get(index) else {
            return false;
        };
        if !first.is_raw() || first.output.start > output.start {
            return false;
        }
        let mut end = first.output.end;
        for span in &self.spans[index + 1..] {
            if end >= output.end || span.kind != SpanKind::JoinedRaw || span.output.start != end {
                break;
            }
            end = span.output.end;
        }
        end >= output.end
    }
}
