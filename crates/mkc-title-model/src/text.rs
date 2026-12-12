//! The text rules of a session title: the cleanup of a model's answer, and the fallback title
//! from the first message.

/// The most Unicode scalar values in a title.
pub const TITLE_LIMIT: usize = 60;

/// The most Unicode scalar values of the first message that a title call sends.
pub(crate) const PROMPT_LIMIT: usize = 4_000;

/// The characters that end a line.
const LINE_BREAKS: [char; 2] = ['\n', '\r'];

/// The pairs of quotes that can surround the title in a model's answer.
const QUOTES: [(char, char); 5] = [('"', '"'), ('\'', '\''), ('“', '”'), ('‘', '’'), ('«', '»')];

/// The label that can lead the title in a model's answer, before its colon.
const LABEL: &str = "title";

/// The title in a model's answer: the first line with text, as plain text, without surrounding
/// quotes, the Markdown marks `#`, `*` and `` ` ``, or a leading `Title:` label, with each
/// underscore as a space and each run of white space as one space, trimmed, and cut to
/// [`TITLE_LIMIT`]. A line has text when text remains after this cleanup. None when no line
/// of the answer has text.
pub fn answer_title(answer: &str) -> Option<String> {
    answer
        .split(LINE_BREAKS)
        .map(answer_line)
        .find(|line| !line.is_empty())
}

/// The fallback title: the first line with text of the first message, with each run of white
/// space as one space, trimmed, and cut to [`TITLE_LIMIT`], with no ellipsis. None only for
/// blank text, which a start refuses.
pub fn fallback_title(message: &str) -> Option<String> {
    message
        .split(LINE_BREAKS)
        .map(|line| cut(&plain(line)))
        .find(|line| !line.is_empty())
}

/// The first [`PROMPT_LIMIT`] Unicode scalar values of a first message.
pub(crate) fn prompt_text(message: &str) -> &str {
    match message.char_indices().nth(PROMPT_LIMIT) {
        Some((end, _)) => message.get(..end).unwrap_or(message),
        None => message,
    }
}

fn answer_line(line: &str) -> String {
    let unmarked: String = line
        .chars()
        .filter(|character| !matches!(character, '#' | '*' | '`'))
        .map(|character| if character == '_' { ' ' } else { character })
        .collect();
    let mut text = plain(&unmarked);
    while let Some(inner) = unwrap_once(&text) {
        text = plain(inner);
    }
    cut(&text)
}

/// The text inside one pair of surrounding quotes, or after one leading `Title:` label.
fn unwrap_once(text: &str) -> Option<&str> {
    QUOTES
        .iter()
        .find_map(|&(open, close)| text.strip_prefix(open)?.strip_suffix(close))
        .or_else(|| after_label(text))
}

fn after_label(text: &str) -> Option<&str> {
    let head = text.get(..LABEL.len())?;
    if !head.eq_ignore_ascii_case(LABEL) {
        return None;
    }
    text.get(LABEL.len()..)?.trim_start().strip_prefix(':')
}

/// One line with each run of white space as one space, trimmed. Every other control character
/// becomes U+FFFD, because a title is plain text and a Postgres text value holds no NUL.
fn plain(line: &str) -> String {
    let words: Vec<String> = line
        .split_whitespace()
        .map(|word| {
            word.chars()
                .map(|character| {
                    if character.is_control() {
                        char::REPLACEMENT_CHARACTER
                    } else {
                        character
                    }
                })
                .collect()
        })
        .collect();
    words.join(" ")
}

/// The first [`TITLE_LIMIT`] Unicode scalar values, with no white space at the end.
fn cut(text: &str) -> String {
    let head: String = text.chars().take(TITLE_LIMIT).collect();
    head.trim_end().to_owned()
}

#[cfg(test)]
#[path = "_tests_/text_tests.rs"]
mod text_tests;
