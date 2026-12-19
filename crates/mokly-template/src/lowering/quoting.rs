//! Quote mixed unquoted values while retaining their text form in split regions.

use std::ops::Range;

use crate::lexer::Lexed;
use crate::source_map::LiteralEdit;

/// Add the quotes needed for a mixed attribute in markup.
pub(crate) fn quote_value(
    source: &str,
    lexed: &Lexed<'_>,
    range: Range<usize>,
    alternative: Option<&str>,
    edits: &mut Vec<LiteralEdit>,
) {
    let edit = |source: Range<usize>, plain: &'static str, kind: usize| {
        let text = alternative.map_or_else(
            || plain.into(),
            |private| {
                let close = if lexed.in_raw(source.start) {
                    "{% endraw %}"
                } else {
                    ""
                };
                let open = if lexed.in_raw(source.end) {
                    "{% raw %}"
                } else {
                    ""
                };
                format!("{close}{{{{ {private}.choice_quote({kind}) }}}}{open}").into()
            },
        );
        LiteralEdit { source, text }
    };
    edits.push(edit(range.start..range.start, "\"", 0));
    for (relative, _) in source[range.clone()].match_indices('"') {
        let at = range.start + relative;
        let index = lexed.tags.partition_point(|tag| tag.source.end <= at);
        if lexed.dropped.skip(at) == at
            && !lexed
                .tags
                .get(index)
                .is_some_and(|tag| tag.source.contains(&at))
        {
            edits.push(edit(at..at + 1, "&quot;", 1));
        }
    }
    edits.push(edit(range.end..range.end, "\"", 2));
}
