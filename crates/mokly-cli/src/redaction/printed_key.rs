//! The identity of the text that a message prints, for a caller that prints
//! each text once.

use super::message::Message;

/// The text that a message prints when no secret is hidden, as an opaque key.
///
/// Two keys are equal when their messages print the same text, whatever the
/// kinds of their parts and the text that does not print. The key holds text
/// that the redactor did not read, so no caller can print it: it has no
/// `Display`, no `Debug`, and no method that returns the text.
#[derive(PartialEq, Eq, PartialOrd, Ord)]
pub struct PrintedKey(String);

impl Message {
    /// Return the key of the text that the message prints.
    pub fn printed_key(&self) -> PrintedKey {
        let mut text = String::new();
        for part in self.parts() {
            for character in part.text().chars() {
                part.write(character, &mut text);
            }
        }
        PrintedKey(text)
    }
}
