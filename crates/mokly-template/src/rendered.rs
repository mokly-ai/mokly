//! Authored source positions of the rendered body text.

use std::ops::Range;
use std::sync::Arc;

use minijinja::OutputSpanKind;
use mokly_model::data::DataValue;

use crate::source_map::SourceMap;

/// What contributed the rendered bytes.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SpanKind {
    /// Literal bytes copied from the source.
    Raw,
    /// Text written by template evaluation.
    Expression,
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
        self.kind == SpanKind::Raw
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
    value: Arc<HandleValue>,
}

impl HandleTable {
    /// The verified occurrences that affect parsing, in output byte order.
    pub fn sites(&self) -> impl ExactSizeIterator<Item = (usize, &str)> + '_ {
        self.entries
            .iter()
            .map(|entry| (entry.start, entry.token.as_str()))
    }

    /// Resolve a decoded whole attribute value at the rendered offset of its first byte.
    /// The offset must refer to the value in the text returned with this table.
    pub fn resolve(&self, value: &str, value_start: usize) -> Option<&HandleValue> {
        let index = self
            .entries
            .binary_search_by_key(&value_start, |entry| entry.start)
            .ok()?;
        let entry = self.entries.get(index)?;
        (entry.token == value).then_some(entry.value.as_ref())
    }

    pub(crate) fn record(&mut self, start: usize, token: String, value: Arc<HandleValue>) {
        self.entries.push(HandleEntry {
            start,
            token,
            value,
        });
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
            SpanKind::Raw => output_offset - span.output.start,
            SpanKind::Expression => 0,
        };
        Some(span.source.start + offset)
    }
}
