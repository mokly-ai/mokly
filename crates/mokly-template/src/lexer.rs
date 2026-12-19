//! Template tag boundaries, authored names, and a source with only tags blanked.

use std::borrow::Cow;
use std::ops::Range;

use minijinja::machinery::{Token, Tokenizer};
use minijinja::syntax::SyntaxConfig;
use minijinja::{Error, ErrorKind};

use crate::dropped_ranges::DroppedRanges;
use crate::error::{ForbiddenUse, TemplateError};
use crate::forbidden::inspect_tag;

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
    raw: Vec<Range<usize>>,
    raw_start: Option<usize>,
}

impl Lexed<'_> {
    pub(crate) fn source(&self) -> &str {
        self.source
    }

    /// Keep unquoted expressions in one HTML token without exposing their contents.
    pub(crate) fn markup_view(&self) -> Cow<'_, str> {
        markup_view(&self.blanked, self.expression_tags())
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
) -> Result<Lexed<'a>, TemplateError> {
    let mut tokenizer = Tokenizer::new(source, name, false, syntax.clone());
    let mut lexed = Lexed {
        source,
        blanked: source.to_owned(),
        tags: Vec::new(),
        forbidden: Vec::new(),
        dropped: DroppedRanges::default(),
        raw: Vec::new(),
        raw_start: None,
    };
    let mut cursor = 0;
    loop {
        match tokenizer.next_token() {
            Ok(Some((token, span))) => {
                let start = span.start_offset as usize;
                blank_hidden(&mut lexed, cursor..start);
                cursor = span.end_offset as usize;
                if matches!(token, Token::VariableStart | Token::BlockStart) {
                    let statement = matches!(token, Token::BlockStart);
                    let tag = read_tag(&mut tokenizer, &mut lexed, start..cursor, statement)?;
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
                let offset = unclosed_hidden_tag(source, cursor)
                    .or_else(|| error.range().map(|range| range.start.min(source.len())));
                return Err(TemplateError::Syntax {
                    offset,
                    source: error,
                });
            }
        }
    }
}

fn read_tag<'a>(
    tokenizer: &mut Tokenizer<'a>,
    lexed: &mut Lexed<'a>,
    opening: Range<usize>,
    statement: bool,
) -> Result<Tag, TemplateError> {
    let mut tokens = Vec::new();
    let error = loop {
        match tokenizer.next_token() {
            Ok(Some((Token::VariableEnd | Token::BlockEnd, span))) => {
                let source = opening.start..span.end_offset as usize;
                inspect_tag(statement, source.clone(), &tokens, &mut lexed.forbidden);
                return Ok(Tag {
                    source,
                    content: opening.end..span.start_offset as usize,
                    statement,
                    block: statement.then(|| block_boundary(&tokens)).flatten(),
                });
            }
            Ok(Some(item)) => tokens.push(item),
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

/// The gaps between root tokens hold comments, raw delimiters, and trimmed whitespace.
fn blank_hidden(lexed: &mut Lexed<'_>, gap: Range<usize>) {
    lexed.dropped.push(gap.clone());
    let source = lexed.source;
    let mut start = gap.start;
    while let Some((relative, close)) = hidden_tag(&source[start..gap.end]) {
        let tag = start + relative;
        let content = tag + 2;
        let Some(end) = source[content..gap.end].find(close) else {
            break;
        };
        start = content + end + close.len();
        if close == "%}" {
            match statement_name(&source[content..content + end]) {
                "raw" => lexed.raw_start = Some(start),
                "endraw" => {
                    if let Some(open) = lexed.raw_start.take() {
                        lexed.raw.push(open..tag);
                    }
                }
                _ => {}
            }
        }
        blank(&mut lexed.blanked, source, tag..start);
    }
}

fn hidden_tag(text: &str) -> Option<(usize, &'static str)> {
    text.as_bytes()
        .windows(2)
        .enumerate()
        .find_map(|(index, pair)| match pair {
            b"{#" => Some((index, "#}")),
            b"{%" => Some((index, "%}")),
            _ => None,
        })
}

/// A complete raw block produces a data token before the lexer goes on to the next tag.
fn unclosed_hidden_tag(source: &str, mut cursor: usize) -> Option<usize> {
    while let Some((relative, close)) = hidden_tag(&source[cursor..]) {
        let start = cursor + relative;
        let content = start + 2;
        let Some(end) = source[content..].find(close) else {
            return Some(start);
        };
        if close == "%}" && statement_name(&source[content..content + end]) == "raw" {
            return Some(start);
        }
        cursor = content + end + close.len();
    }
    None
}

fn statement_name(text: &str) -> &str {
    text.trim_matches(|ch: char| ch.is_ascii_whitespace() || matches!(ch, '-' | '+'))
}

fn blank(blanked: &mut String, source: &str, range: Range<usize>) {
    let spaces: String = source[range.clone()]
        .bytes()
        .map(|byte| {
            if matches!(byte, b'\r' | b'\n') {
                char::from(byte)
            } else {
                ' '
            }
        })
        .collect();
    blanked.replace_range(range, &spaces);
}
