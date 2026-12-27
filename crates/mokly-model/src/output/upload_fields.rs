//! Upload metadata values whose only constructor applies their rule, and the
//! error that names the field and the reason.

use std::fmt;
use std::path::Path;

use serde::Serialize;

use crate::fixed;
use crate::fixed::Fixed;
use crate::message_text::MessageText;
use crate::output::error::FormatError;
use crate::output::validation::{portable_path, text};
use crate::paths::slash_separated;

/// Maximum length of a branch name or a base ref in UTF-8 bytes.
const TEXT_LIMIT: usize = 255;

/// The branch name of a publication.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct Branch(String);

/// The base ref of a comparison.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct BaseRef(String);

/// The path of the configuration file from the Git root, with `/` separators.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct ConfigPath(String);

impl Branch {
    /// Accept a nonempty name of at most 255 bytes without a control character.
    pub fn new(name: &str) -> Result<Self, FieldError> {
        match text_fault(name) {
            None => Ok(Self(name.to_owned())),
            Some(fault) => Err(FieldError::Branch {
                name: name.to_owned(),
                fault,
            }),
        }
    }

    /// Accept the bytes of a name that Git gives. A name that is not UTF-8 is rejected,
    /// and the error holds it with replacement characters.
    pub fn from_git(name: &[u8]) -> Result<Self, FieldError> {
        match str::from_utf8(name) {
            Ok(name) => Self::new(name),
            Err(_) => Err(FieldError::Branch {
                name: String::from_utf8_lossy(name).into_owned(),
                fault: TextFault::NotUtf8,
            }),
        }
    }

    /// The name as Git or GitHub Actions gives it.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl BaseRef {
    /// Accept a nonempty ref of at most 255 bytes without a control character.
    pub fn new(name: &str) -> Result<Self, FieldError> {
        match text_fault(name) {
            None => Ok(Self(name.to_owned())),
            Some(fault) => Err(FieldError::BaseRef {
                name: name.to_owned(),
                fault,
            }),
        }
    }

    /// The ref as the command line or the configuration gives it.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl ConfigPath {
    /// Accept a configuration file below the Git root whose path is portable.
    pub fn new(file: &Path, git_root: &Path) -> Result<Self, FieldError> {
        let Ok(inside) = file.strip_prefix(git_root) else {
            return Err(FieldError::ConfigPath {
                path: file.to_string_lossy().into_owned(),
                fault: PathFault::Outside,
            });
        };
        let path = slash_separated(inside);
        match path_fault(&path) {
            None => Ok(Self(path)),
            Some(fault) => Err(FieldError::ConfigPath { path, fault }),
        }
    }

    /// The path from the Git root.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// An input of `publish` that the upload metadata cannot hold.
#[derive(Clone, Debug, Eq, PartialEq, thiserror::Error)]
pub enum FieldError {
    /// The branch name breaks the text rule.
    Branch {
        /// Rejected name.
        name: String,
        /// Broken part of the rule.
        fault: TextFault,
    },
    /// The base ref breaks the text rule.
    BaseRef {
        /// Rejected ref.
        name: String,
        /// Broken part of the rule.
        fault: TextFault,
    },
    /// The configuration path breaks the portable-path rule.
    ConfigPath {
        /// Path from the Git root, or the whole path of a file outside it.
        path: String,
        /// Broken part of the rule.
        fault: PathFault,
    },
}

/// Why a branch name or a base ref breaks the text rule.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TextFault {
    /// The value is empty.
    Empty,
    /// The value has more than 255 bytes.
    TooLong,
    /// The value has a Unicode category Cc character.
    Control,
    /// The value has bytes that are not UTF-8.
    NotUtf8,
}

/// Why a configuration path breaks the portable-path rule.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PathFault {
    /// The file is not below the Git root.
    Outside,
    /// The path has more than 1024 bytes.
    TooLong,
    /// The path has a Unicode category Cc character.
    Control,
    /// The path has a backslash in a name.
    Backslash,
    /// The path has a colon in a name.
    Colon,
    /// The path has an empty, `.`, or `..` part.
    Segment,
}

impl FieldError {
    /// The text of the error, as `Display` writes it: the crate tag, the
    /// problem, and the recovery. Only the value is input.
    pub fn text(&self) -> MessageText {
        MessageText::from(fixed!("[mokly-model/upload-field] "))
            .append(self.problem())
            .fixed(fixed!(" "))
            .fixed(self.recovery())
    }

    /// The sentence that names the input, the reason, and the value. Mokly's
    /// words are fixed, and the value is input.
    pub fn problem(&self) -> MessageText {
        let (words, value) = match self {
            Self::Branch { name, fault } => (
                match fault {
                    TextFault::Empty => fixed!("The branch name is empty"),
                    TextFault::TooLong => fixed!("The branch name has more than 255 bytes"),
                    TextFault::Control => fixed!("The branch name has a control character"),
                    TextFault::NotUtf8 => fixed!("The branch name is not UTF-8"),
                },
                name,
            ),
            Self::BaseRef { name, fault } => (
                match fault {
                    TextFault::Empty => fixed!("The base ref is empty"),
                    TextFault::TooLong => fixed!("The base ref has more than 255 bytes"),
                    TextFault::Control => fixed!("The base ref has a control character"),
                    TextFault::NotUtf8 => fixed!("The base ref is not UTF-8"),
                },
                name,
            ),
            Self::ConfigPath { path, fault } => (
                match fault {
                    PathFault::Outside => {
                        fixed!("The configuration file is outside the Git repository")
                    }
                    PathFault::TooLong => {
                        fixed!("The configuration path has more than 1024 bytes")
                    }
                    PathFault::Control => {
                        fixed!("The configuration path has a control character")
                    }
                    PathFault::Backslash => fixed!("The configuration path has a backslash"),
                    PathFault::Colon => fixed!("The configuration path has a colon"),
                    PathFault::Segment => {
                        fixed!("The configuration path has an empty, . or .. part")
                    }
                },
                path,
            ),
        };
        let problem = MessageText::from(words);
        if value.is_empty() {
            return problem.fixed(fixed!("."));
        }
        problem.fixed(fixed!(": ")).input(value).fixed(fixed!("."))
    }

    /// The action that makes the input valid.
    pub fn recovery(&self) -> Fixed {
        match self {
            Self::Branch { .. } => fixed!("Rename the branch, then publish again."),
            Self::BaseRef { .. } => {
                fixed!("Set --base or review.base to another ref or to a commit.")
            }
            Self::ConfigPath {
                fault: PathFault::Outside,
                ..
            } => fixed!("Move the configuration into the repository, then publish again."),
            Self::ConfigPath {
                fault: PathFault::TooLong,
                ..
            } => fixed!("Move the configuration to a shorter path, then publish again."),
            Self::ConfigPath { .. } => fixed!("Rename that file or folder, then publish again."),
        }
    }
}

/// Writes [`FieldError::text`].
impl fmt::Display for FieldError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

fn text_fault(value: &str) -> Option<TextFault> {
    if text(value, TEXT_LIMIT) {
        None
    } else if value.is_empty() {
        Some(TextFault::Empty)
    } else if value.len() > TEXT_LIMIT {
        Some(TextFault::TooLong)
    } else {
        Some(TextFault::Control)
    }
}

fn path_fault(path: &str) -> Option<PathFault> {
    match portable_path(path) {
        Ok(()) => None,
        Err(FormatError::TooLarge) => Some(PathFault::TooLong),
        Err(_) if path.chars().any(char::is_control) => Some(PathFault::Control),
        Err(_) if path.contains('\\') => Some(PathFault::Backslash),
        Err(_) if path.contains(':') => Some(PathFault::Colon),
        Err(_) => Some(PathFault::Segment),
    }
}

#[cfg(test)]
#[path = "../_tests_/upload_fields_tests.rs"]
mod upload_fields_tests;
