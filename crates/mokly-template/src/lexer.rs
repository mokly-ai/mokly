//! Template tag boundaries, authored names, and a source with only tags blanked.

use std::borrow::Cow;
use std::cell::OnceCell;
use std::ops::Range;

use minijinja::machinery::{Span, Token, Tokenizer};
use minijinja::syntax::SyntaxConfig;
use minijinja::{Error, ErrorKind};
use mokly_model::prop_schema::PropSchema;

use crate::dropped_ranges::DroppedRanges;
use crate::error::{ForbiddenUse, TemplateError};
use crate::forbidden::inspect_tag;
use crate::lowering::explicit_prop_path;
use crate::markup::MarkupView;

#[path = "lexer_hidden.rs"]
mod hidden;

use self::hidden::{blank, blank_hidden, unclosed_hidden_tag};

pub(crate) struct Tag {
    pub(crate) source: Range<usize>,
    pub(crate) content: Range<usize>,
    pub(crate) statement: bool,
    pub(crate) block: Option<BlockBoundary>,
}

pub(crate) enum BlockBoundary {
    Open(&'static str),
    Branch,
    Close,
}

pub(crate) struct Lexed<'a> {
    source: &'a str,
    pub(crate) blanked: String,
    pub(crate) tags: Vec<Tag>,
    pub(crate) forbidden: Vec<ForbiddenUse>,
    pub(crate) dropped: DroppedRanges,
    html_view: OnceCell<MarkupView<'a>>,
    raw: Vec<Range<usize>>,
    raw_start: Option<usize>,
}

impl<'a> Lexed<'a> {
    pub(crate) fn source(&self) -> &str {
        self.source
    }

    /// Keep unquoted expressions in one HTML token without exposing their contents.
    pub(crate) fn markup_view(&self) -> Cow<'_, str> {
        markup_view(&self.blanked, self.expression_tags())
    }

    pub(crate) fn html_view(&self) -> &MarkupView<'a> {
        self.html_view
            .get_or_init(|| MarkupView::new(self, &self.markup_view()))
    }

    pub(crate) fn expression_tags(&self) -> impl Iterator<Item = Range<usize>> + '_ {
        self.tags
            .iter()
            .filter(|tag| !tag.statement)
            .map(|tag| tag.source.clone())
    }

    pub(crate) fn tags_from(&self, offset: usize) -> &[Tag] {
        let index = self.tags.partition_point(|tag| tag.source.start < offset);
        &self.tags[index..]
    }

    /// A parser error at end of input can name the block that still needs a close tag.
    pub(crate) fn unclosed_block(&self) -> Option<usize> {
        let mut blocks = Vec::new();
        for tag in &self.tags {
            match tag.block {
                Some(BlockBoundary::Open(end)) => blocks.push((end, tag.source.start)),
                Some(BlockBoundary::Close)
                    if blocks.last().is_some_and(|(end, _)| {
                        *end == self.source[tag.content.clone()].trim()
                    }) =>
                {
                    blocks.pop();
                }
                _ => {}
            }
        }
        blocks.last().map(|(_, opener)| *opener)
    }

    /// Find a lookup name that does not occur in authored text or expressions.
    pub(crate) fn private_name(&self, base: &str) -> String {
        let underscores = self
            .source
            .match_indices(base)
            .map(|(start, _)| {
                self.source[start + base.len()..]
                    .bytes()
                    .take_while(|byte| *byte == b'_')
                    .count()
                    + 1
            })
            .max()
            .unwrap_or(0);
        format!("{base}{}", "_".repeat(underscores))
    }

    pub(crate) fn in_raw(&self, offset: usize) -> bool {
        let index = self.raw.partition_point(|range| range.end < offset);
        self.raw
            .get(index)
            .is_some_and(|range| range.start <= offset)
    }
}

pub(crate) fn markup_view(
    blanked: &str,
    expressions: impl Iterator<Item = Range<usize>>,
) -> Cow<'_, str> {
    let mut view = Cow::Borrowed(blanked);
    for range in expressions {
        view.to_mut()
            .replace_range(range.clone(), &"x".repeat(range.len()));
    }
    view
}

pub(crate) fn scan<'a>(
    source: &'a str,
    name: &'a str,
    syntax: &SyntaxConfig,
    schema: &PropSchema,
) -> Result<Lexed<'a>, TemplateError> {
    let mut base = 0;
    let mut tokenizer = Tokenizer::new(source, name, false, syntax.clone());
    let mut lexed = Lexed {
        source,
        blanked: source.to_owned(),
        tags: Vec::new(),
        forbidden: Vec::new(),
        dropped: DroppedRanges::default(),
        html_view: OnceCell::new(),
        raw: Vec::new(),
        raw_start: None,
    };
    let mut cursor = 0;
    loop {
        match tokenizer.next_token() {
            Ok(Some((token, span))) => {
                let start = base + span.start_offset as usize;
                blank_hidden(&mut lexed, cursor..start);
                cursor = base + span.end_offset as usize;
                if matches!(token, Token::VariableStart | Token::BlockStart) {
                    let statement = matches!(token, Token::BlockStart);
                    let opening = start..cursor;
                    let tag = if !statement
                        && let Some((tag, next)) = legacy_print(source, opening.clone(), schema)
                    {
                        // MiniJinja found a real opener. Resume in template mode after
                        // the legacy expression and keep all byte offsets authored.
                        base = next;
                        tokenizer = Tokenizer::new(&source[base..], name, false, syntax.clone());
                        tag
                    } else {
                        read_tag(&mut tokenizer, &mut lexed, opening, statement, base)?
                    };
                    cursor = tag.source.end;
                    blank(&mut lexed.blanked, source, tag.source.clone());
                    lexed.tags.push(tag);
                }
            }
            Ok(None) => {
                blank_hidden(&mut lexed, cursor..source.len());
                return Ok(lexed);
            }
            Err(error) => {
                let offset = unclosed_hidden_tag(source, cursor).or_else(|| {
                    error
                        .range()
                        .map(|range| (base + range.start).min(source.len()))
                });
                return Err(TemplateError::Syntax {
                    offset,
                    source: error,
                });
            }
        }
    }
}

/// Match a declared legacy path before MiniJinja treats its keys as tokens.
fn legacy_print(source: &str, opening: Range<usize>, schema: &PropSchema) -> Option<(Tag, usize)> {
    let after = &source[opening.end..];
    let close = after.find("}}")?;
    let text = &after[..close];
    let (end, trim) = if explicit_prop_path(text, schema) {
        (close, false)
    } else {
        let marker = text.as_bytes().last().copied()?;
        let prefix = text.strip_suffix(['-', '+'])?;
        if !explicit_prop_path(prefix, schema) {
            return None;
        }
        (prefix.len(), marker == b'-')
    };
    let source_end = opening.end + close + 2;
    let remaining = &source[source_end..];
    let next = if trim {
        source.len() - remaining.trim_start().len()
    } else {
        source_end
    };
    Some((
        Tag {
            source: opening.start..source_end,
            content: opening.end..opening.end + end,
            statement: false,
            block: None,
        },
        next,
    ))
}

fn authored_span(mut span: Span, base: usize) -> Span {
    let base = u32::try_from(base).unwrap_or(u32::MAX);
    span.start_offset = span.start_offset.saturating_add(base);
    span.end_offset = span.end_offset.saturating_add(base);
    span
}

fn read_tag<'a>(
    tokenizer: &mut Tokenizer<'a>,
    lexed: &mut Lexed<'a>,
    opening: Range<usize>,
    statement: bool,
    base: usize,
) -> Result<Tag, TemplateError> {
    let mut tokens = Vec::new();
    let error = loop {
        match tokenizer.next_token() {
            Ok(Some((Token::VariableEnd | Token::BlockEnd, span))) => {
                let source = opening.start..base + span.end_offset as usize;
                inspect_tag(statement, source.clone(), &tokens, &mut lexed.forbidden);
                return Ok(Tag {
                    source,
                    content: opening.end..base + span.start_offset as usize,
                    statement,
                    block: statement.then(|| block_boundary(&tokens)).flatten(),
                });
            }
            Ok(Some((token, span))) => tokens.push((token, authored_span(span, base))),
            Ok(None) => break Error::new(ErrorKind::SyntaxError, "unclosed template tag"),
            Err(error) => break error,
        }
    };
    Err(TemplateError::Syntax {
        offset: Some(opening.start),
        source: error,
    })
}

fn block_boundary(tokens: &[(Token<'_>, minijinja::machinery::Span)]) -> Option<BlockBoundary> {
    let Some((Token::Ident(name), _)) = tokens.first() else {
        return None;
    };
    let end = match *name {
        "if" => "endif",
        "for" => "endfor",
        "with" => "endwith",
        "filter" => "endfilter",
        "macro" => "endmacro",
        "call" => "endcall",
        "set"
            if !matches!(
                tokens
                    .iter()
                    .find(|(token, _)| matches!(token, Token::Assign | Token::Pipe)),
                Some((Token::Assign, _))
            ) =>
        {
            "endset"
        }
        "endif" | "endfor" | "endwith" | "endfilter" | "endmacro" | "endcall" | "endset" => {
            return Some(BlockBoundary::Close);
        }
        "else" | "elif" => return Some(BlockBoundary::Branch),
        _ => return None,
    };
    Some(BlockBoundary::Open(end))
}
