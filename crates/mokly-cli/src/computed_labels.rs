//! Labels of other Mokly crates that terminal lines print as computed parts:
//! the codes of catalogue, HTML, and model diagnostics, and the kind word of
//! a warning subject.
//!
//! Each label is a string literal of its own crate, so it is compiled into
//! the binary. It is not a literal at the call site, so it cannot be fixed
//! text, which only the [`fixed!`](mokly_model::fixed!) macro builds. Each
//! newtype holds the enum that picks the label, or the label that the enum
//! picked, and its doc comment proves that its text holds no input.

use std::fmt;

use mokly_catalogue::diagnostic::{self, WarningSubject};
use mokly_html::diagnostic_code;
use mokly_model::diagnostic::DiagnosticCode;

use crate::redaction::Computed;

/// The code of a catalogue diagnostic, such as `component-props`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct CatalogueCode(pub diagnostic::Code);

impl fmt::Display for CatalogueCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0.as_str())
    }
}

/// The text is the protocol code that `Code::as_str` of `mokly-catalogue`
/// picks for each variant of the enum. The enum holds no data, and each code
/// is a string literal of that crate, so the text holds no input.
impl Computed for CatalogueCode {}

/// The code of an HTML render diagnostic, such as `html-props`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct HtmlCode(pub diagnostic_code::Code);

impl fmt::Display for HtmlCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0.as_str())
    }
}

/// The text is the diagnostic code that `Code::as_str` of `mokly-html` picks
/// for each variant of the enum. The enum holds no data, and each code is a
/// string literal of that crate, so the text holds no input.
impl Computed for HtmlCode {}

/// The code of a component or prop diagnostic of the model, such as
/// `component-schema`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ModelCode(pub DiagnosticCode);

impl fmt::Display for ModelCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0.as_str())
    }
}

/// The text is the protocol code that `DiagnosticCode::as_str` of
/// `mokly-model` picks for each variant of the enum. The enum holds no data,
/// and each code is a string literal of that crate, so the text holds no
/// input.
impl Computed for ModelCode {}

/// The kind word that starts the printed subject of a build warning, with the
/// space after it, such as `entry `.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct SubjectKind(&'static str);

impl SubjectKind {
    /// Return the kind word of the subject, or `None` for a route, whose
    /// printed subject is its path alone.
    pub fn of(subject: &WarningSubject) -> Option<Self> {
        subject.printed_kind().map(Self)
    }
}

impl fmt::Display for SubjectKind {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0)
    }
}

/// Only [`SubjectKind::of`] builds one, from `WarningSubject::printed_kind`
/// of `mokly-catalogue`. That function picks a string literal of its crate by
/// the variant and never reads the path that the variant holds, so the text
/// holds no input.
impl Computed for SubjectKind {}
