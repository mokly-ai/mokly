//! Find the source regions that can have more than one HTML tokenization.

use std::ops::Range;

use crate::attribute_values::html_space;
use crate::html_layout::HtmlLayout;
use crate::lexer::{BlockBoundary, Lexed};
use crate::markup::MarkupView;

/// Neutralize the openings of text regions that cross a template block boundary.
pub(crate) fn split_markup(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    layout: &HtmlLayout,
) -> Option<(String, usize)> {
    let mut starts = Vec::new();
    for element in &layout.text_elements {
        if crosses_block(view, lexed, element.opening.end..element.text_end) {
            starts.push((
                element.opening.start,
                element.opening.start + 1..element.opening.start + 2,
            ));
        }
    }
    for comment in &layout.comments {
        if crosses_block(view, lexed, comment.clone())
            && view.text().get(comment.start..comment.start + 4) == Some("<!--")
        {
            starts.push((comment.start, comment.start..comment.start + 4));
        }
    }
    let first = starts.iter().map(|(start, _)| *start).min()?;
    let mut alternate = view.text().to_owned();
    for (_, opening) in starts {
        let replacement = if opening.len() == 1 { "z" } else { "    " };
        alternate.replace_range(opening, replacement);
    }
    Some((alternate, first))
}

fn crosses_block(view: &MarkupView<'_>, lexed: &Lexed<'_>, range: Range<usize>) -> bool {
    let range = view.authored_range(range);
    let mut depth = 0;
    for tag in lexed
        .tags_from(range.start)
        .iter()
        .take_while(|tag| tag.source.start < range.end)
    {
        match tag.block {
            Some(BlockBoundary::Open(_)) => depth += 1,
            Some(BlockBoundary::Close | BlockBoundary::Branch) if depth == 0 => return true,
            Some(BlockBoundary::Close) => depth -= 1,
            _ => {}
        }
    }
    depth != 0
}

/// Contents of elements whose tag name is written or continued by a template.
pub(crate) fn generated_elements(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    layout: &HtmlLayout,
) -> Vec<Range<usize>> {
    let is_generated = |tag: &Range<usize>, prefix: usize| {
        let name_start = tag.start + prefix;
        let name_end = tag_name_end(view, name_start, tag.end);
        !view.literal_tag_name(name_start, name_end - name_start)
    };
    let mut boundaries = Vec::new();
    boundaries.extend(
        layout
            .start_tags
            .iter()
            .filter(|tag| is_generated(tag, 1))
            .map(|tag| (tag.end, true)),
    );
    boundaries.extend(
        layout
            .end_tags
            .iter()
            .filter(|tag| is_generated(tag, 2))
            .map(|tag| (tag.start, false)),
    );
    for (opener, is_start) in statement_tag_openers(view, lexed) {
        if !is_start {
            boundaries.push((opener, false));
        } else if let Some(end) = view.text()[opener..].find('>') {
            boundaries.push((opener + end + 1, true));
        }
    }
    boundaries.sort_unstable();
    boundaries.dedup();
    let mut open = Vec::new();
    let mut ranges = Vec::new();
    for (offset, opening) in boundaries {
        if opening {
            open.push(offset);
        } else if let Some(start) = open.pop() {
            ranges.push(start..offset);
        }
    }
    ranges.extend(open.into_iter().map(|start| start..view.text().len()));
    ranges
}

pub(crate) fn tag_name_end(view: &MarkupView<'_>, start: usize, tag_end: usize) -> usize {
    start
        + view.text().as_bytes()[start..tag_end]
            .iter()
            .take_while(|&&byte| !html_space(byte) && !matches!(byte, b'/' | b'>'))
            .count()
}

/// Find openers that the HTML tokenizer loses when a leading statement becomes spaces.
pub(crate) fn statement_tag_openers<'a>(
    view: &'a MarkupView<'_>,
    lexed: &'a Lexed<'_>,
) -> impl Iterator<Item = (usize, bool)> + 'a {
    lexed
        .tags
        .iter()
        .filter(|tag| tag.statement)
        .filter_map(|tag| {
            let start = view.view_offset(tag.source.start);
            let before = &view.text().as_bytes()[..start];
            if before.ends_with(b"</") {
                Some((start - 2, false))
            } else if before.ends_with(b"<") {
                Some((start - 1, true))
            } else {
                None
            }
        })
}

/// Find prints that lose their output spans when MiniJinja captures generated HTML.
pub(crate) fn captured_prints(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    layout: &HtmlLayout,
    split: usize,
    generated: &[Range<usize>],
    captures: &[Range<usize>],
) -> Vec<usize> {
    let mut prints = Vec::new();
    for tag in &lexed.tags {
        if tag.statement || !in_capture(captures, tag.source.start) {
            continue;
        }
        let offset = view.view_offset(tag.source.start);
        if (offset >= split || generated.iter().any(|range| range.contains(&offset)))
            && !layout
                .start_tags
                .iter()
                .chain(&layout.end_tags)
                .any(|tag| tag.contains(&offset))
        {
            prints.push(tag.source.start);
        }
    }
    prints
}

pub(crate) fn in_capture(captures: &[Range<usize>], offset: usize) -> bool {
    let index = captures.partition_point(|capture| capture.end <= offset);
    captures
        .get(index)
        .is_some_and(|capture| capture.contains(&offset))
}

/// Ranges whose output MiniJinja captures before it can return output spans.
pub(crate) fn capture_ranges(lexed: &Lexed<'_>) -> Vec<Range<usize>> {
    let mut stack = Vec::new();
    let mut start = None;
    let mut ranges = Vec::new();
    for tag in &lexed.tags {
        match tag.block {
            Some(BlockBoundary::Open(end)) => {
                let capture = matches!(end, "endmacro" | "endcall" | "endset" | "endfilter");
                if capture && start.is_none() {
                    start = Some(tag.source.end);
                }
                stack.push(capture);
            }
            Some(BlockBoundary::Close) => {
                if stack.pop() == Some(true)
                    && !stack.contains(&true)
                    && let Some(open) = start.take()
                {
                    ranges.push(open..tag.source.start);
                }
            }
            _ => {}
        }
    }
    ranges
}
