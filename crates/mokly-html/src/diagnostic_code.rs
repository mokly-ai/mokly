//! Typed render diagnostic categories shared by HTML, graph, and terminal adapters.
//!
//! The local macro `words!` names the word of each code once. It gives the
//! word to [`Code::as_fixed`], and the compiler joins it into the crate tag of
//! `Code::tag`, so each word has one copy.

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
    /// Template syntax or evaluation failure.
    HtmlTemplate,
    /// Invalid supplied or declared slot.
    HtmlSlot,
    /// An unknown catalogue destination.
    UnknownLinkTarget,
    /// A destination with a recorded replacement path.
    MovedLinkTarget,
}

/// Give each variant of [`Code`] its word, from one literal: the word itself
/// and the crate tag that holds it.
macro_rules! words {
    ($($variant:ident => $word:literal,)+) => {
        impl Code {
            /// Exact diagnostic spelling for terminal presentation, as fixed
            /// text of a message.
            pub fn as_fixed(self) -> Fixed {
                match self {
                    $(Self::$variant => fixed!($word),)+
                }
            }

            /// The crate tag of an authoring failure with this code, such as
            /// `[mokly-html/html-props] `, as one fixed part of its text.
            pub(crate) fn tag(self) -> Fixed {
                match self {
                    $(Self::$variant => fixed!("[mokly-html/", $word, "] "),)+
                }
            }
        }
    };
}

words! {
    BuildInvalid => "build-invalid",
    HtmlElement => "html-element",
    HtmlAttribute => "html-attribute",
    HtmlProps => "html-props",
    HtmlTemplate => "html-template",
    HtmlSlot => "html-slot",
    UnknownLinkTarget => "unknown-link-target",
    MovedLinkTarget => "moved-link-target",
}
