//! Typed render diagnostic categories shared by HTML, graph, and terminal adapters.

use std::fmt;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;

/// Stable public diagnostic code for rendering failures.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Code {
    /// Invalid final output or navigation.
    BuildInvalid,
    /// Invalid authored element or ignore wrapper.
    HtmlElement,
    /// Invalid coerced component attribute.
    HtmlAttribute,
    /// Invalid template prop reference.
    HtmlProps,
    /// Invalid supplied or declared slot.
    HtmlSlot,
    /// An unknown catalogue destination.
    UnknownLinkTarget,
    /// A destination with a recorded replacement path.
    MovedLinkTarget,
}

impl Code {
    /// Exact diagnostic spelling for terminal presentation.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::BuildInvalid => "build-invalid",
            Self::HtmlElement => "html-element",
            Self::HtmlAttribute => "html-attribute",
            Self::HtmlProps => "html-props",
            Self::HtmlSlot => "html-slot",
            Self::UnknownLinkTarget => "unknown-link-target",
            Self::MovedLinkTarget => "moved-link-target",
        }
    }

    /// The crate tag of an authoring failure with this code, such as
    /// `[mokly-html/html-props] `, as one fixed part of its text.
    pub(crate) fn tag(self) -> Fixed {
        match self {
            Self::BuildInvalid => fixed!("[mokly-html/build-invalid] "),
            Self::HtmlElement => fixed!("[mokly-html/html-element] "),
            Self::HtmlAttribute => fixed!("[mokly-html/html-attribute] "),
            Self::HtmlProps => fixed!("[mokly-html/html-props] "),
            Self::HtmlSlot => fixed!("[mokly-html/html-slot] "),
            Self::UnknownLinkTarget => fixed!("[mokly-html/unknown-link-target] "),
            Self::MovedLinkTarget => fixed!("[mokly-html/moved-link-target] "),
        }
    }
}

impl fmt::Display for Code {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_str())
    }
}
