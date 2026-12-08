//! The title of an agent branch's pull request.

/// GitHub's limit for the title of a pull request, in characters.
const TITLE_CHARACTERS: usize = 256;

/// The title of the branch's first session, or, until that session has a
/// title, the first line of text of its first message.
///
/// The text is trimmed and cut to 256 characters on a character boundary. A
/// title of only white space counts as no title. The result is absent when
/// neither the title nor the message has text.
pub(super) fn pull_request_title(title: Option<&str>, message: Option<&str>) -> Option<String> {
    let text = title
        .map(str::trim)
        .filter(|title| !title.is_empty())
        .or_else(|| {
            message?
                .lines()
                .map(str::trim)
                .find(|line| !line.is_empty())
        })?;
    Some(text.chars().take(TITLE_CHARACTERS).collect())
}

#[cfg(test)]
#[path = "_tests_/title_tests.rs"]
mod title_tests;
