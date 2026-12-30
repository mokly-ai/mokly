//! What the source roots and the watch rules take by themselves.

use mokly_catalogue::discovery::SourceKind;

use crate::event::{Action, Event, Kind};

use super::Plan;

impl Plan {
    /// The action of a source root, a stylesheet folder, or a watch rule for `event`.
    pub fn authored(&self, event: &Event) -> Option<Action> {
        if self.denied(&event.path, event.kind == Kind::Directory) {
            return None;
        }
        for (root, globs, stories_only) in &self.source_roots {
            if let Ok(suffix) = event.path.strip_prefix(root)
                && (event.kind == Kind::Directory
                    || suffix
                        .file_name()
                        .is_some_and(|name| name == "_folder.json")
                    || ((!stories_only
                        || SourceKind::from_path(&suffix.to_string_lossy())
                            == SourceKind::Stories)
                        && globs.is_match(suffix)))
            {
                return Some(Action::Rebuild);
            }
        }
        for (root, globs) in &self.directories {
            if let Ok(suffix) = event.path.strip_prefix(root)
                && (event.kind == Kind::Directory || globs.is_match(suffix))
            {
                return Some(Action::Rebuild);
            }
        }
        self.rule(&event.path)
    }
}
