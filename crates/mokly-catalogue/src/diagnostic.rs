//! Stable source-attributed catalogue diagnostics.

use std::borrow::Cow;

use mokly_model::catalogue::SourceLocation;
use serde_json::Value;

/// A saved Storybook view displays its render failure.
pub const STORY_RENDER_FAILED: &str = "story-render-failed";

/// Quote a string with the JSON escapes used by build warning messages.
pub fn json_quoted(value: &str) -> String {
    let mut output = String::from("\"");
    for character in value.chars() {
        match character {
            '"' => output.push_str("\\\""),
            '\\' => output.push_str("\\\\"),
            character if character.is_control() => {
                output.push_str(&format!("\\u{:04x}", character as u32));
            }
            character => output.push(character),
        }
    }
    output.push('"');
    output
}

/// Stable catalogue diagnostic code. Automation can branch on this enum.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Code {
    /// JavaScript authoring diagnostic `component-schema`.
    ComponentSchema,
    /// JavaScript authoring diagnostic `component-props`.
    ComponentProps,
    /// JavaScript authoring diagnostic `component-element`.
    ComponentElement,
    /// JavaScript authoring diagnostic `component-controls`.
    ComponentControls,
    /// JavaScript authoring diagnostic `component-slots`.
    ComponentSlots,
    /// JavaScript authoring diagnostic `duplicate-export`.
    DuplicateExport,
    /// JavaScript authoring diagnostic `array-export`.
    ArrayExport,
    /// JavaScript authoring diagnostic `empty-module`.
    EmptyModule,
    /// JavaScript authoring diagnostic `unknown-link-definition`.
    UnknownLinkDefinition,
    /// JavaScript authoring diagnostic `invalid-definition`.
    InvalidDefinition,

    /// Invalid configuration.
    ConfigInvalid,
    /// Invalid path segment.
    InvalidSegment,
    /// Invalid complete path.
    InvalidPath,
    /// Authored file path fails the repository path rule.
    InvalidSourcePath,
    /// Two entries or a leaf and folder have one identity.
    DuplicatePath,
    /// Identities differ only in ASCII case.
    CaseCollision,
    /// An index collapses to an empty path.
    RootIndex,
    /// One directory has two index documents.
    DuplicateIndex,
    /// Two records describe one folder.
    DuplicateFolder,
    /// A record has no corresponding folder.
    UnusedFolder,
    /// Order names no child.
    UnknownFolderChild,
    /// Invalid folder record.
    InvalidFolder,
    /// Invalid HTML metadata.
    HtmlFrontMatter,
    /// Forbidden, unresolved, or cyclic element.
    HtmlElement,
    /// Invalid component prop input.
    HtmlAttribute,
    /// Invalid template reference.
    HtmlProps,
    /// Invalid slot declaration or use.
    HtmlSlot,
    /// Nested variants.
    InvalidVariants,
    /// Unknown authoring field.
    InvalidField,
    /// A previous path equals the current path.
    InvalidMovedFrom,
    /// A previous path names a current entry.
    MovedFromCurrent,
    /// Two entries claim one prior path.
    DuplicateMovedFrom,
    /// Invalid document metadata.
    DocumentFrontMatter,
    /// Invalid shared entry metadata or relationship.
    InvalidMetadata,
    /// Missing logical link target.
    UnknownLinkTarget,
    /// Missing target with a known prior path.
    MovedLinkTarget,
}

impl Code {
    /// Exact kebab-case protocol identifier.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::ComponentSchema => "component-schema",
            Self::ComponentProps => "component-props",
            Self::ComponentElement => "component-element",
            Self::ComponentControls => "component-controls",
            Self::ComponentSlots => "component-slots",
            Self::DuplicateExport => "duplicate-export",
            Self::ArrayExport => "array-export",
            Self::EmptyModule => "empty-module",
            Self::UnknownLinkDefinition => "unknown-link-definition",
            Self::InvalidDefinition => "invalid-definition",

            Self::ConfigInvalid => "config-invalid",
            Self::InvalidSegment => "invalid-segment",
            Self::InvalidPath => "invalid-path",
            Self::InvalidSourcePath => "invalid-source-path",
            Self::DuplicatePath => "duplicate-path",
            Self::CaseCollision => "case-collision",
            Self::RootIndex => "root-index",
            Self::DuplicateIndex => "duplicate-index",
            Self::DuplicateFolder => "duplicate-folder",
            Self::UnusedFolder => "unused-folder",
            Self::UnknownFolderChild => "unknown-folder-child",
            Self::InvalidFolder => "invalid-folder",
            Self::HtmlFrontMatter => "html-front-matter",
            Self::HtmlElement => "html-element",
            Self::HtmlAttribute => "html-attribute",
            Self::HtmlProps => "html-props",
            Self::HtmlSlot => "html-slot",
            Self::InvalidVariants => "invalid-variants",
            Self::InvalidField => "invalid-field",
            Self::InvalidMovedFrom => "invalid-moved-from",
            Self::MovedFromCurrent => "moved-from-current",
            Self::DuplicateMovedFrom => "duplicate-moved-from",
            Self::DocumentFrontMatter => "document-front-matter",
            Self::InvalidMetadata => "invalid-metadata",
            Self::UnknownLinkTarget => "unknown-link-target",
            Self::MovedLinkTarget => "moved-link-target",
        }
    }
}

/// One exact diagnostic, with a separate source coordinate for tooling.
#[derive(Clone, Debug)]
pub struct Issue {
    /// Stable diagnostic code.
    pub code: Code,
    /// Exact contract text. Identity messages include their source attribution.
    pub message: String,
    /// One-based source coordinate, when available.
    pub location: Option<SourceLocation>,
    /// Final entry identity, separate from the exact diagnostic text.
    pub entry_path: Option<String>,
    /// The owning contract includes source attribution in the exact text.
    pub message_has_location: bool,
}

impl Issue {
    /// Build a diagnostic without a source coordinate.
    pub fn new(code: Code, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            location: None,
            entry_path: None,
            message_has_location: false,
        }
    }

    /// Attach a source coordinate without changing the normative message.
    pub fn at(mut self, source: SourceLocation) -> Self {
        self.location = Some(source);
        self
    }
}

/// Build the shared diagnostic for an authored file outside the repository path rule.
pub(crate) fn invalid_source_path(path: &str) -> Issue {
    Issue {
        code: Code::InvalidSourcePath,
        message: format!(
            "{path}: the path has a backslash or a colon; rename the file or its directory"
        ),
        location: Some(SourceLocation {
            path: path.into(),
            line: 0,
            column: 0,
            export: None,
        }),
        entry_path: None,
        message_has_location: true,
    }
}

/// Private non-fatal warning subject. Exactly one route or subject is encoded.
#[derive(Clone, Debug, Eq, PartialEq, Ord, PartialOrd)]
pub enum WarningSubject {
    /// A rendered document route.
    Route(String),
    /// A resolved screen, page, document, or use-case entry.
    Entry(String),
    /// A resolved component entry.
    Component(String),
    /// A folder, empty for the top level.
    Folder(String),
    /// Configuration file relative to the repository.
    Configuration(String),
}

impl WarningSubject {
    /// The kind word that starts the printed subject, with the space that
    /// separates it from the path, such as `entry `. A route has no kind
    /// word: its printed subject is its path alone.
    pub fn printed_kind(&self) -> Option<&'static str> {
        match self {
            Self::Route(_) => None,
            Self::Entry(_) => Some("entry "),
            Self::Component(_) => Some("component "),
            Self::Folder(_) => Some("folder "),
            Self::Configuration(_) => Some("configuration "),
        }
    }

    /// The path of the printed subject: a route as it is, and each other
    /// path as a JSON string.
    pub fn printed_path(&self) -> Cow<'_, str> {
        match self {
            Self::Route(path) => Cow::Borrowed(path.as_str()),
            Self::Entry(path)
            | Self::Component(path)
            | Self::Folder(path)
            | Self::Configuration(path) => Cow::Owned(Value::String(path.clone()).to_string()),
        }
    }
}

/// One normalized, non-fatal build warning.
#[derive(Clone, Debug, Eq, PartialEq, Ord, PartialOrd)]
pub struct Warning {
    /// Stable warning code.
    pub code: &'static str,
    /// Exactly one route or subject.
    pub subject: WarningSubject,
    /// Single-line detail without subject prefix.
    pub message: String,
}

impl Warning {
    /// Protocol subject presentation: the kind word of the subject, when it
    /// has one, and its printed path.
    pub fn printed_subject(&self) -> String {
        let kind = self.subject.printed_kind().unwrap_or_default();
        format!("{kind}{}", self.subject.printed_path())
    }
}

/// Sort and deduplicate warnings by the terminal contract, independently of execution order.
pub fn normalize_warnings(warnings: &mut Vec<Warning>) {
    warnings.sort_by_cached_key(|warning| {
        (
            warning.printed_subject(),
            warning.message.clone(),
            warning.code,
            warning.subject.clone(),
        )
    });
    warnings.dedup();
}

#[cfg(test)]
#[path = "_tests_/diagnostic_tests.rs"]
mod diagnostic_tests;
