//! What is at a path after a load of a Storybook `main.*`.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::MetadataExt;
use std::path::Path;
use std::time::SystemTime;

use mokly_sidecar::storybook::{FolderLink, FoundPath, MainLoad};
use mokly_source_interface::error::SourceError;
use mokly_source_interface::read_states::FileState;

use crate::serve_watch_files::Observers;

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
    /// A link to a folder, or a link that leads nowhere.
    Link(FolderLink),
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
            Self::Folder(_) | Self::Link(_) => None,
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
            (Self::Link(left), Self::Link(right)) => leads_as(left, right),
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
            (Self::Link(link), Some(FoundPath::Link(found))) => leads_as(link, found),
            _ => false,
        }
    }

    /// Whether this content is still at `path`, without the paths below a folder. `made` tells
    /// that a load made the folder of `path`.
    pub(super) fn holds(&self, path: &Path, made: bool, files: &dyn Observers) -> bool {
        match self {
            Self::File {
                digest,
                state,
                link,
            } => {
                // A load can move a file into a folder that it made without a look at the file.
                let kept = || !made || state.is_none() || files.link(path).is_some() == *link;
                files.holds(path, state.as_ref(), digest.as_deref()) && kept()
            }
            Self::Folder(names) => {
                files.entry(path).folder && files.entries(path).is_ok_and(|now| now == *names)
            }
            Self::Link(FolderLink { target, folder, .. }) => {
                let target = dunce::simplified(Path::new(target));
                files.link(path).is_some_and(|now| now == target)
                    && folder_identity(path).as_ref() == Some(folder)
            }
        }
    }
}

/// The identity of the folder at `path` or behind its links, an empty text for nothing, else none.
/// Windows gives the number of a folder in more than one form.
pub(super) fn folder_identity(path: &Path) -> Option<String> {
    let folder = match fs::metadata(path) {
        Ok(folder) => folder,
        Err(source) => {
            let error = SourceError::Io {
                operation: "stat",
                path: path.into(),
                source,
            };
            return (error.is_vanished() || error.is_symlink_error()).then(String::new);
        }
    };
    if !folder.is_dir() {
        return None;
    }
    let born = folder.created().ok();
    let born = born.and_then(|time| time.duration_since(SystemTime::UNIX_EPOCH).ok());
    let born = born.unwrap_or_default().as_nanos();
    #[cfg(unix)]
    return Some(format!("{}:{}:{born}", folder.dev(), folder.ino()));
    #[cfg(not(unix))]
    Some(born.to_string())
}

/// Whether `link` leads as `last` did. A folder that a load made again is another one, which is no
/// edit.
fn leads_as(last: &FolderLink, link: &FolderLink) -> bool {
    last.target == link.target && (last.made || link.made || last.folder == link.folder)
}

/// What `load` left at each path that it changed, relative to the source root.
pub(super) fn left_by(load: &MainLoad) -> BTreeMap<String, Content> {
    let mut contents = BTreeMap::new();
    for (folder, names) in &load.folders {
        contents.insert(folder.clone(), Content::Folder(names.clone()));
    }
    for (path, link) in &load.folder_links {
        contents.insert(path.clone(), Content::Link(link.clone()));
    }
    for file in &load.written {
        let content = Content::File {
            digest: file.digest.clone(),
            state: file.state.clone().map(FileState::from),
            link: load.links.contains(&file.path),
        };
        contents.insert(file.path.clone(), content);
    }
    contents
}
