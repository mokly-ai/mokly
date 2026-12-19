//! Keep computed tag starts identifiable across MiniJinja captures.

use std::borrow::Cow;
use std::collections::BTreeSet;
use std::ops::Range;
use std::sync::Arc;

use crate::lexer::Lexed;
use crate::markup::MarkupView;
use crate::mixed_markup::{in_capture, statement_tag_openers, tag_name_end};
use crate::source_map::LiteralEdit;

#[derive(Default)]
pub(crate) struct CapturedTags {
    pub(crate) marker: Option<String>,
    pub(crate) literal_names: Option<Arc<BTreeSet<String>>>,
}

impl CapturedTags {
    pub(crate) fn collect(
        view: &MarkupView<'_>,
        lexed: &Lexed<'_>,
        tags: &[Range<usize>],
        captures: &[Range<usize>],
        edits: &mut Vec<LiteralEdit>,
    ) -> Self {
        if captures.is_empty() {
            return Self::default();
        }
        let mut computed = BTreeSet::new();
        let mut literal = BTreeSet::new();
        for tag in tags {
            let opener = view.authored_offset(tag.start);
            if !in_capture(captures, opener) {
                continue;
            }
            let start = tag.start + 1;
            let end = tag_name_end(view, start, tag.end);
            let name = view.text()[start..end].to_ascii_lowercase();
            let tag_name = view.tag_name(start, &name, end - start);
            if !tag_name.is_literal() {
                computed.insert(opener);
            } else if tag_name.is_custom_element() {
                literal.insert(name);
            }
        }
        for (opener, is_start) in statement_tag_openers(view, lexed) {
            let opener = view.authored_offset(opener);
            if is_start && in_capture(captures, opener) {
                computed.insert(opener);
            }
        }
        let marker = (!computed.is_empty()).then(|| format!("{}⟫", lexed.private_name("⟪")));
        if let Some(marker) = &marker {
            edits.extend(computed.into_iter().map(|opener| LiteralEdit {
                source: opener..opener,
                text: Cow::Owned(marker.clone()),
            }));
            edits.sort_by_key(|edit| edit.source.start);
        }
        Self {
            marker,
            literal_names: (!literal.is_empty()).then(|| Arc::new(literal)),
        }
    }
}
