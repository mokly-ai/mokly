//! Read the style sources of a document side for token tracing.

use std::collections::BTreeSet;

use mokly_css::document_readers::DocumentReaders;
use mokly_css::syntax;
use mokly_model::review_affected::ReviewSide;

use crate::css_documents::CssDocument;
use crate::css_documents::sources::StyleSource;
use crate::inline_styles::name_faces;
use crate::resource_memo::ResourceMemo;

pub(crate) fn add(
    readers: &mut DocumentReaders,
    document: &CssDocument<'_>,
    memo: &dyn ResourceMemo,
    side: ReviewSide,
) {
    let sources = &document.sources;
    let styles: BTreeSet<_> = sources
        .entries
        .iter()
        .filter_map(|entry| match entry {
            StyleSource::Style {
                text,
                ownerless_head,
            } => Some((text.as_ref(), *ownerless_head)),
            StyleSource::Sheet(_) => None,
        })
        .collect();
    for (text, ownerless_head) in styles {
        let mut text = text.to_owned();
        if ownerless_head {
            text.push('\n');
            let references = syntax::references(&text);
            name_faces(&mut text, &document.source, &references);
        }
        readers.add_sheet(memo.parse(text.as_bytes()));
    }
    let Ok(sheets) = sources.sheets(memo, side) else {
        readers.mark_incomplete();
        return;
    };
    if sources.incomplete
        || sheets.incomplete
        || sources
            .uses
            .iter()
            .any(|route| reads_tokens(memo, side, route))
    {
        readers.mark_incomplete();
    }
    for route in sheets.routes {
        match memo.read(side, &route) {
            Ok(Some(bytes)) => readers.add_sheet(memo.parse(&bytes)),
            _ => readers.mark_incomplete(),
        }
    }
}

/// Whether an SVG file that a `use` element copies into the document can read a token. Tracing
/// does not read its elements, so any `var(` in its text, or an unreadable file, leaves its
/// readers unknown.
fn reads_tokens(memo: &dyn ResourceMemo, side: ReviewSide, route: &str) -> bool {
    let Ok(Some(bytes)) = memo.read(side, route) else {
        return true;
    };
    bytes
        .windows(4)
        .any(|window| window.eq_ignore_ascii_case(b"var("))
}
