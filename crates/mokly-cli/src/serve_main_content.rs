//! What is at a path after a load of a Storybook `main.*`.

use std::collections::BTreeSet;

use mokly_sidecar::storybook::FoundPath;
use mokly_source_interface::read_states::FileState;

/// What a load left at a path.
pub(super) enum Content {
    /// A file, or nothing when the state is none.
    File {
        digest: Option<String>,
        state: Option<FileState>,
        /// The path is a link to the file.
        link: bool,
    },
    /// The names in a folder.
    Folder(BTreeSet<String>),
}

impl Default for Content {
    fn default() -> Self {
        Self::NOTHING
    }
}

impl Content {
    pub(super) const NOTHING: Self = Self::File {
        digest: None,
        state: None,
        link: false,
    };

    pub(super) fn digest(&self) -> Option<&String> {
        match self {
            Self::File { digest, .. } => digest.as_ref(),
            Self::Folder(_) => None,
        }
    }

    pub(super) fn present(&self) -> bool {
        !matches!(self, Self::File { state: None, .. })
    }

    /// Whether a load left the same content again. The state of a file does not matter.
    pub(super) fn same(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::File { digest: left, .. }, Self::File { digest: right, .. }) => left == right,
            (Self::Folder(left), Self::Folder(right)) => left == right,
            _ => false,
        }
    }

    /// Whether the next load found this content untouched.
    pub(super) fn is(&self, found: Option<&FoundPath>) -> bool {
        match (self, found) {
            (Self::File { state, .. }, None) => state.is_none(),
            (Self::File { state, .. }, Some(FoundPath::File(found))) => {
                *state == Some(FileState::from(found.clone()))
            }
            (Self::Folder(names), Some(FoundPath::Folder(found))) => names == found,
            _ => false,
        }
    }
}
