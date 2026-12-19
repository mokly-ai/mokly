//! Source-attributed URL policy for composed HTML and Markdown documents.

use mokly_model::catalogue::SourceLocation;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic_code::Code;
use crate::error::{Result, invalid};
use crate::tree::{self, Node};

/// Validate final href and src values before resource traversal.
pub fn validate(nodes: &[Node], fallback: &SourceLocation) -> Result<()> {
    for node in tree::walk(nodes) {
        if let Node::Element(element) = node {
            for name in [fixed!("href"), fixed!("src")] {
                if let Some(url) = element.get(name.as_str())
                    && !allowed(url)
                {
                    return Err(invalid(
                        Code::BuildInvalid,
                        rejection_reason(name, &element.name, url),
                    )
                    .at(element.source.clone().unwrap_or_else(|| fallback.clone())));
                }
            }
        }
    }
    Ok(())
}

/// Build the diagnostic for a URL rejected by the document policy. The
/// attribute name is one of Mokly's words, so it stays fixed. The element
/// name and the URL are input, and the quotes around the URL are fixed.
pub(crate) fn rejection_reason(name: Fixed, tag: &str, url: &str) -> MessageText {
    let message = MessageText::from(fixed!("unsafe rendered document: "))
        .fixed(name)
        .fixed(fixed!(" on <"))
        .input(tag)
        .fixed(fixed!("> is not an allowed URL: \""))
        .escaped_input(url, Escape::JsonValue)
        .fixed(fixed!("\""));
    if scheme(url).is_some_and(|name| name.eq_ignore_ascii_case("data")) {
        message.fixed(fixed!(
            "; remove the dataurl loader from moduleResolution.loaders so that Mokly delivers the imported file"
        ))
    } else {
        message
    }
}

/// Check document URL syntax; the public closure separately checks local paths.
pub(crate) fn allowed(url: &str) -> bool {
    if url.trim() != url
        || url.starts_with('/')
        || url.contains('\\')
        || url.chars().any(char::is_control)
    {
        return false;
    }
    scheme(url).is_none_or(|name| {
        ["http", "https", "mailto"]
            .iter()
            .any(|allowed| name.eq_ignore_ascii_case(allowed))
    })
}

fn scheme(url: &str) -> Option<&str> {
    let prefix = url.split(['/', '?', '#']).next().unwrap_or(url);
    prefix.split_once(':').map(|(name, _)| name).filter(|name| {
        name.starts_with(|c: char| c.is_ascii_alphabetic())
            && name
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"+-.".contains(&c))
    })
}
