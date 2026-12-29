//! What a raw notification tells about the directory at its path.

use std::path::Path;

use crate::backend::is_directory;
use crate::event::{Event, Kind, Source};

use super::NativeObserver;
use super::moves::Recovered;

impl NativeObserver {
    /// Look at the path of `event`, and renew the watches of a directory that moved. A directory
    /// that only got another write, mode, owner, or time gives no event. `recovered` is the state
    /// before this batch, because a named move renews a watch only for the next one.
    pub(super) fn resolve(&self, mut event: Event, recovered: &Recovered) -> Option<Event> {
        let directory = |path: &Path| is_directory(self.tree.as_ref(), path);
        if matches!(event.kind, Kind::Modify | Kind::Metadata) {
            if !directory(&event.path) {
                event.kind = Kind::File;
            } else if !event.moved {
                return None;
            }
        }
        let renames = matches!(event.kind, Kind::Rename | Kind::Directory);
        if event.kind == Kind::Rename {
            event.kind = if directory(&event.path) {
                Kind::Directory
            } else {
                Kind::Membership
            };
        }
        // An atomic save also moves its path, and no folder is or was there.
        event.moved = event.moved
            && event.kind != Kind::Directory
            && (directory(&event.path) || self.below(&event.path));
        event.source = match event.source {
            Source::Named => recovered.source(&event.path),
            Source::Replayed => Source::Named,
            Source::Recovered | Source::Inferred => event.source,
        };
        if event.moved || renames {
            self.renew(&event.path, renames && event.source == Source::Named);
        }
        Some(event)
    }
}
