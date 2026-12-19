//! Preserve the prop diagnostics of JavaScript page markup, which has no props.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic_code::Code;
use crate::error::{HtmlError, Result, invalid};

pub(crate) fn check_expression(text: &str) -> Result<()> {
    if let Some((_, text)) = text.split_once("{{")
        && let Some((path, _)) = text.split_once("}}")
    {
        return Err(undeclared(path.trim_ascii()));
    }
    Ok(())
}

pub(crate) fn undeclared(path: &str) -> HtmlError {
    invalid(
        Code::HtmlProps,
        MessageText::from(fixed!("undeclared prop reference ")).input(path),
    )
}
