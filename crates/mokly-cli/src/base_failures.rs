//! The words of a failed comparison and of a failed Git read of the base ref.
//! Each line prints other words than the text of its failure. That text stays
//! in place as text that does not print, so the redactor matches a secret that
//! spans it.

use mokly_compare::error::Error;
use mokly_git::error;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::build::{COMPARISON, COMPARISON_CAUSE, COMPARISON_FAILED, GIT_CAUSE, GIT_FAILED};
use crate::recovery_output::tagged;
use crate::redaction::Message;

/// The text of a failed comparison before its cause.
pub(crate) fn comparison(base: &str) -> Message {
    tagged(Message::new())
        .fixed(COMPARISON)
        .in_place_of(&MessageText::new(), fixed!("base ref "))
        .fixed(fixed!("\""))
        .escaped_input(base, Escape::Debug)
        .fixed(fixed!("\""))
        .fixed(COMPARISON_FAILED)
        .fixed(COMPARISON_CAUSE)
}

/// A comparison that stopped at a failed Git read.
pub(crate) fn comparison_git(base: &str, source: &Error) -> Message {
    let start = MessageText::from(COMPARISON).fixed(fixed!("\""));
    let cause = MessageText::from(fixed!("\""))
        .fixed(COMPARISON_FAILED)
        .fixed(COMPARISON_CAUSE)
        .append(source.text());
    let start = tagged(Message::new()).in_place_of(&start, GIT_FAILED);
    unreadable(unescaped(start, base), &cause)
}

/// A build that could not read the Git information of the base ref.
pub(crate) fn git(base: &str, source: &error::Error) -> Message {
    let cause = MessageText::from(GIT_CAUSE).input(source);
    unreadable(tagged(Message::from(GIT_FAILED).input(base)), &cause)
}

/// The advice, which prints in the place of the cause.
fn unreadable(start: Message, cause: &MessageText) -> Message {
    start.in_place_of(cause, fixed!(". Check the repository and configured base."))
}

/// Add the base ref as input. Each character that the text of the failure
/// escapes prints in the place of its escaped form, so a match reads either.
fn unescaped(message: Message, base: &str) -> Message {
    base.chars().fold(message, |message, character| {
        let mut escaped = String::new();
        Escape::Debug.write(character, &mut escaped);
        if escaped.chars().eq([character]) {
            return message.input(character);
        }
        message.in_place_of(
            &MessageText::new().input(escaped),
            Message::new().input(character),
        )
    })
}
