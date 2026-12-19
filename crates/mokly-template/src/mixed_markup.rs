//! Find the source regions that can have more than one HTML tokenization.

use std::ops::Range;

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
        let length = view.text().as_bytes()[name_start..tag.end]
            .iter()
            .take_while(|&&byte| !byte.is_ascii_whitespace() && !matches!(byte, b'/' | b'>'))
            .count();
        !view.literal_tag_name(name_start, length)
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
    // A leading statement is blanked to spaces, so it can hide the whole tag.
    for tag in lexed.tags.iter().filter(|tag| tag.statement) {
        let start = view.view_offset(tag.source.start);
        let before = &view.text().as_bytes()[..start];
        if before.ends_with(b"</") {
            boundaries.push((start - 2, false));
        } else if before.ends_with(b"<")
            && let Some(end) = view.text()[start..].find('>')
        {
            boundaries.push((start + end + 1, true));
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

/// Find prints that lose their output spans when MiniJinja captures generated HTML.
pub(crate) fn captured_prints(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    layout: &HtmlLayout,
    split: usize,
    generated: &[Range<usize>],
) -> Vec<usize> {
    let mut captures = Vec::new();
    let mut prints = Vec::new();
    for tag in &lexed.tags {
        match tag.block {
            Some(BlockBoundary::Open(block)) => captures.push(matches!(
                block,
                "endmacro" | "endcall" | "endset" | "endfilter"
            )),
            Some(BlockBoundary::Close) => {
                captures.pop();
            }
            _ => {}
        }
        if tag.statement || !captures.contains(&true) {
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
