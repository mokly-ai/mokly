//! The text of an authoring failure starts with the whole crate tag of its code.

use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use crate::diagnostic_code::Code;
use crate::error::HtmlError;

#[test]
fn an_authoring_failure_starts_with_the_whole_tag_of_its_code() {
    let error = HtmlError::Invalid {
        code: Code::HtmlSlot,
        message: MessageText::from(fixed!("undeclared slot placeholder ")).input("aside"),
        location: None,
    };
    assert_eq!(
        error.to_string(),
        "[mokly-html/html-slot] undeclared slot placeholder aside"
    );
    assert_eq!(
        error.text().parts()[0],
        MessagePart::Fixed(fixed!("[mokly-html/html-slot] "))
    );
}
