//! Stable source-attributed catalogue diagnostics.

use std::path::PathBuf;

use mokly_model::catalogue::SourceLocation;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

/// A saved Storybook view displays its render failure.
pub const STORY_RENDER_FAILED: &str = "story-render-failed";

/// A part or some of its views can only run as static documents.
pub const LIVE_UNAVAILABLE: &str = "live-unavailable";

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
        self.as_fixed().as_str()
    }

    /// Exact kebab-case protocol identifier, as fixed text of a message.
    pub fn as_fixed(self) -> Fixed {
        match self {
            Self::ComponentSchema => fixed!("component-schema"),
            Self::ComponentProps => fixed!("component-props"),
            Self::ComponentElement => fixed!("component-element"),
            Self::ComponentControls => fixed!("component-controls"),
            Self::ComponentSlots => fixed!("component-slots"),
            Self::DuplicateExport => fixed!("duplicate-export"),
            Self::ArrayExport => fixed!("array-export"),
            Self::EmptyModule => fixed!("empty-module"),
            Self::UnknownLinkDefinition => fixed!("unknown-link-definition"),
            Self::InvalidDefinition => fixed!("invalid-definition"),

            Self::ConfigInvalid => fixed!("config-invalid"),
            Self::InvalidSegment => fixed!("invalid-segment"),
            Self::InvalidPath => fixed!("invalid-path"),
            Self::InvalidSourcePath => fixed!("invalid-source-path"),
            Self::DuplicatePath => fixed!("duplicate-path"),
            Self::CaseCollision => fixed!("case-collision"),
            Self::RootIndex => fixed!("root-index"),
            Self::DuplicateIndex => fixed!("duplicate-index"),
            Self::DuplicateFolder => fixed!("duplicate-folder"),
            Self::UnusedFolder => fixed!("unused-folder"),
            Self::UnknownFolderChild => fixed!("unknown-folder-child"),
            Self::InvalidFolder => fixed!("invalid-folder"),
            Self::HtmlFrontMatter => fixed!("html-front-matter"),
            Self::HtmlElement => fixed!("html-element"),
            Self::HtmlAttribute => fixed!("html-attribute"),
            Self::HtmlProps => fixed!("html-props"),
            Self::HtmlSlot => fixed!("html-slot"),
            Self::InvalidVariants => fixed!("invalid-variants"),
            Self::InvalidField => fixed!("invalid-field"),
            Self::InvalidMovedFrom => fixed!("invalid-moved-from"),
            Self::MovedFromCurrent => fixed!("moved-from-current"),
            Self::DuplicateMovedFrom => fixed!("duplicate-moved-from"),
            Self::DocumentFrontMatter => fixed!("document-front-matter"),
            Self::InvalidMetadata => fixed!("invalid-metadata"),
            Self::UnknownLinkTarget => fixed!("unknown-link-target"),
            Self::MovedLinkTarget => fixed!("moved-link-target"),
        }
    }
}

/// One exact diagnostic, with a separate source coordinate for tooling.
#[derive(Clone, Debug)]
pub struct Issue {
    /// Stable diagnostic code.
    pub code: Code,
    /// Exact contract text: Mokly's fixed words and the input values, such as
    /// authored names, paths, and parser text. Identity messages include their
    /// source attribution.
    pub message: MessageText,
    /// One-based source coordinate, when available.
    pub location: Option<SourceLocation>,
    /// Final entry identity, separate from the exact diagnostic text.
    pub entry_path: Option<Box<str>>,
    /// The owning contract includes source attribution in the exact text.
    pub message_has_location: bool,
    /// The absolute path that a setting names and that holds nothing. A file there can repair the
    /// issue. No text prints it.
    pub missing: Option<Box<PathBuf>>,
}

impl Issue {
    /// Build a diagnostic without a source coordinate. The message is fixed
    /// words, such as `fixed!("…")`, or a [`MessageText`] of fixed words and
    /// input values.
    pub fn new(code: Code, message: impl Into<MessageText>) -> Self {
        Self {
            code,
            message: message.into(),
            location: None,
            entry_path: None,
            message_has_location: false,
            missing: None,
        }
    }

    /// Name the absent path that can repair the issue.
    pub fn missing(mut self, path: PathBuf) -> Self {
        self.missing = Some(Box::new(path));
        self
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
        message: MessageText::new().input(path).fixed(fixed!(
            ": the path has a backslash or a colon; rename the file or its directory"
        )),
        location: Some(SourceLocation {
            path: path.into(),
            line: 0,
            column: 0,
            export: None,
        }),
        entry_path: None,
        message_has_location: true,
        missing: None,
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
    /// The printed subject: the kind word, with the space that separates it
    /// from the path and the opening quote, such as `entry "`, as fixed text,
    /// then the path as input that prints as the body of a JSON string, then
    /// the closing quote. A route has no kind word: its printed subject is its
    /// path alone, as it is.
    pub fn text(&self) -> MessageText {
        let (kind, path) = match self {
            Self::Route(path) => return MessageText::new().input(path),
            Self::Entry(path) => (fixed!("entry \""), path),
            Self::Component(path) => (fixed!("component \""), path),
            Self::Folder(path) => (fixed!("folder \""), path),
            Self::Configuration(path) => (fixed!("configuration \""), path),
        };
        MessageText::from(kind)
            .escaped_input(path, Escape::JsonValue)
            .fixed(fixed!("\""))
    }
}

/// One normalized, non-fatal build warning.
#[derive(Clone, Debug, Eq, PartialEq, Ord, PartialOrd)]
pub struct Warning {
    /// Stable warning code.
    pub code: &'static str,
    /// Exactly one route or subject.
    pub subject: WarningSubject,
    /// Single-line detail without subject prefix: Mokly's fixed words and
    /// the input values, such as authored names and paths.
    pub message: MessageText,
}

impl Warning {
    /// Protocol subject presentation: the joined text of
    /// [`WarningSubject::text`].
    pub fn printed_subject(&self) -> String {
        self.subject.text().joined()
    }
}

/// Sort and deduplicate warnings by the terminal contract, independently of execution order.
pub fn normalize_warnings(warnings: &mut Vec<Warning>) {
    warnings.sort_by_cached_key(|warning| {
        (
            warning.printed_subject(),
            warning.message.joined(),
            warning.code,
            warning.subject.clone(),
        )
    });
    warnings.dedup();
}

#[cfg(test)]
#[path = "_tests_/diagnostic_tests.rs"]
mod diagnostic_tests;
