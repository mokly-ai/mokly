//! Source attribution shared by schema and props checks.
//!
//! The text of a diagnostic is [`Diagnostic::text`]: its code and Mokly's
//! words as fixed parts, and the entry, the variant, the path, and the values
//! of its message as input parts. `Display` writes the same text, so each
//! word has one copy.

use std::fmt;

use crate::escaped_input::Escape;
use crate::fixed;
use crate::fixed::Fixed;
use crate::message_text::MessageText;

/// The authoring boundary that selects the protocol diagnostic.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum AuthoringKind {
    /// HTML screen or component front matter.
    Html,
    /// A JavaScript definition, including a screen.
    JavaScript,
    /// A Storybook definition, identified by its story.
    Story,
}

/// Attribution supplied by the catalogue registry or reader.
#[derive(Clone, Debug)]
pub struct Context {
    /// Repository-relative file and export, or entry path.
    pub entry: String,
    /// Saved variant slug, when present.
    pub variant: Option<String>,
    /// Authoring boundary.
    pub kind: AuthoringKind,
}

/// Stable diagnostics selected by the authoring boundary.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DiagnosticCode {
    /// HTML schema or front matter failed validation.
    HtmlFrontMatter,
    /// An HTML prop value failed validation.
    HtmlAttribute,
    /// A JavaScript schema failed validation.
    ComponentSchema,
    /// JavaScript or story props failed validation.
    ComponentProps,
}

impl DiagnosticCode {
    /// Return the exact protocol diagnostic name.
    pub fn as_str(self) -> &'static str {
        self.as_fixed().as_str()
    }

    /// Return the exact protocol diagnostic name, as fixed text of a message.
    pub fn as_fixed(self) -> Fixed {
        match self {
            Self::HtmlFrontMatter => fixed!("html-front-matter"),
            Self::HtmlAttribute => fixed!("html-attribute"),
            Self::ComponentSchema => fixed!("component-schema"),
            Self::ComponentProps => fixed!("component-props"),
        }
    }
}

impl fmt::Display for DiagnosticCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_str())
    }
}

/// A diagnostic with an exact JSON Pointer into the rejected input.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Diagnostic {
    /// Protocol diagnostic code.
    pub code: DiagnosticCode,
    /// Source entry or story.
    pub entry: String,
    /// Saved variant slug, when present.
    pub variant: Option<String>,
    /// JSON Pointer; the empty string names the root.
    pub path: String,
    /// Safe validation detail: Mokly's words as fixed parts, and each value,
    /// such as a limit or the text of the JSON Schema validator, as input.
    pub message: MessageText,
}

impl Context {
    /// Attach source context and select the schema or props diagnostic.
    pub fn diagnostic(
        &self,
        schema: bool,
        path: &str,
        message: impl Into<MessageText>,
    ) -> Diagnostic {
        Diagnostic {
            code: match (self.kind, schema) {
                (AuthoringKind::Html, true) => DiagnosticCode::HtmlFrontMatter,
                (AuthoringKind::Html, false) => DiagnosticCode::HtmlAttribute,
                (_, true) => DiagnosticCode::ComponentSchema,
                (_, false) => DiagnosticCode::ComponentProps,
            },
            entry: self.entry.clone(),
            variant: self.variant.clone(),
            path: path.to_owned(),
            message: message.into(),
        }
    }
}

impl Diagnostic {
    /// The text of the diagnostic, as `Display` writes it: the code and
    /// Mokly's words are fixed, the entry, the variant, and the path are
    /// input, the quotes around the path are fixed, and the message keeps its
    /// own parts.
    pub fn text(&self) -> MessageText {
        let mut text = MessageText::from(self.code.as_fixed())
            .fixed(fixed!(": "))
            .input(&self.entry);
        if let Some(variant) = &self.variant {
            text = text.fixed(fixed!(" variant ")).input(variant);
        }
        text.fixed(fixed!(" at \""))
            .escaped_input(&self.path, Escape::Debug)
            .fixed(fixed!("\": "))
            .append(self.message.clone())
    }
}

/// Writes [`Diagnostic::text`].
impl fmt::Display for Diagnostic {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
