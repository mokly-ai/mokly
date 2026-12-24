//! The text of a composition failure in a render diagnostic: its route or its
//! source location, the public tag of its code, and its message.

use mokly_html::diagnostic_code::Code;
use mokly_html::error::HtmlError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::error::ModelError;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::redaction::{LineFeeds, Message};
use crate::render_errors::location;
use crate::tag_prefixes::without_leading_tag;
use crate::unprinted::Unprinted;

/// The text of the failure as a diagnostic prints it. `unprinted` says whether
/// it also holds the text of the failure that it does not print.
pub(crate) fn html(error: &HtmlError, unprinted: Unprinted) -> Message {
    let text = error.text();
    let before = |end: &MessageText| unprinted.before(&text, end);
    let wrapped = |source: &HtmlError| before(&source.text()).append(html(source, unprinted));
    match error {
        HtmlError::Attempt { source, .. } => wrapped(source),
        HtmlError::Runtime { source } => before(&source.message).text(&source.message),
        HtmlError::Route { source, .. } | HtmlError::Located { source, .. }
            if source.runtime_diagnostic().is_some() || source.location().is_some() =>
        {
            wrapped(source)
        }
        HtmlError::Route { route, source } => unprinted
            .tag(&text)
            .input(route)
            .fixed(fixed!(": "))
            .append(html(source, unprinted)),
        HtmlError::Located { location, source } => unprinted
            .tag(&text)
            .append(place(location, unprinted))
            .fixed(fixed!(": "))
            .append(html(source, unprinted)),
        HtmlError::Invalid {
            code,
            message,
            location: source,
        } => {
            let mut printed = source.as_ref().map_or_else(Message::new, |source| {
                location(source, LineFeeds::Escape).fixed(fixed!(": "))
            });
            if *code != Code::BuildInvalid {
                printed = printed
                    .fixed(fixed!("[mokly/"))
                    .fixed(code.as_fixed())
                    .fixed(fixed!("] "));
            }
            unprinted
                .in_place_of(before(message), &MessageText::new(), printed)
                .text(message)
        }
        HtmlError::Props { source } => match source {
            ModelError::Props(diagnostic) | ModelError::Schema(diagnostic) => {
                let variant = diagnostic
                    .variant
                    .as_ref()
                    .map_or_else(Message::new, |variant| {
                        Message::new().fixed(fixed!(" variant ")).input(variant)
                    });
                let code = Message::new()
                    .fixed(fixed!("[mokly/"))
                    .fixed(diagnostic.code.as_fixed())
                    .fixed(fixed!("] "));
                let words = MessageText::from(diagnostic.code.as_fixed()).fixed(fixed!(": "));
                unprinted
                    .in_place_of(before(&diagnostic.text()), &words, code)
                    .input(&diagnostic.entry)
                    .append(variant)
                    .fixed(fixed!(" at \""))
                    .escaped_input(&diagnostic.path, Escape::Debug)
                    .fixed(fixed!("\": "))
                    .text(&diagnostic.message)
            }
            ModelError::Internal(source) => before(&source.text()).text(&source.text()),
        },
        HtmlError::FragmentUnavailable { .. } => Message::new().text(&without_leading_tag(&text)),
        HtmlError::Internal(source) => before(&source.text()).text(&source.text()),
    }
}

/// The source location of a failure. The text of the failure always holds the
/// line and the column, which a location with an export name or without a line
/// does not print.
fn place(source: &SourceLocation, unprinted: Unprinted) -> Message {
    let printed = location(source, LineFeeds::Escape);
    let coordinate = MessageText::from(fixed!(":"))
        .input(source.line)
        .fixed(fixed!(":"))
        .input(source.column);
    match (unprinted, &source.export) {
        (Unprinted::Keep, Some(export)) => Message::new().input(&source.path).in_place_of(
            &coordinate,
            Message::new().fixed(fixed!(" export ")).input(export),
        ),
        (Unprinted::Keep, None) if source.line == 0 || source.column == 0 => {
            printed.left_out_text(&coordinate)
        }
        _ => printed,
    }
}
