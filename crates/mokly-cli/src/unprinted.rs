//! The text of a failure that a diagnostic leaves out or prints in other
//! words. It stays in place as text that does not print, so the redactor
//! matches a secret that spans it.

use mokly_model::message_text::MessageText;

use crate::redaction::Message;

/// Add input that does not print.
pub(crate) fn left_out(message: Message, text: &str) -> Message {
    message.left_out_text(&MessageText::new().input(text))
}

/// The text of a failure before `end`, such as the text of its cause, as text
/// that does not print. It is empty when the text does not end with `end`.
pub(crate) fn before(text: &MessageText, end: &MessageText) -> MessageText {
    let parts = text.parts().strip_suffix(end.parts()).unwrap_or_default();
    parts
        .iter()
        .cloned()
        .fold(MessageText::new(), MessageText::left_out)
}

/// The crate tag at the start of the text of a failure, as text that does not
/// print.
pub(crate) fn leading_tag(text: &MessageText) -> MessageText {
    let tag = text.parts().first().cloned();
    tag.into_iter()
        .fold(MessageText::new(), MessageText::left_out)
}
