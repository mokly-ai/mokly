//! The paths that Mokly writes itself, which start no action.

use std::path::Path;

use mokly_model::output::reservation::is_reservation_name;

use super::Plan;

impl Plan {
    /// Whether Mokly writes `path` itself. No written path of a rule admits it.
    pub(super) fn generated(&self, path: &Path) -> bool {
        path.starts_with(&self.output) || self.reservation(path)
    }

    /// Whether `path` is a reservation folder or lies in one, at any depth below its root.
    pub(super) fn reservation(&self, path: &Path) -> bool {
        self.below_root(path).is_some_and(|path| {
            let mut names = path.iter().filter_map(|name| name.to_str());
            names.any(is_reservation_name)
        })
    }

    /// `path` below the deepest root that contains it, or else below the repository.
    pub(super) fn below_root<'p>(&self, path: &'p Path) -> Option<&'p Path> {
        let root = path
            .ancestors()
            .find(|ancestor| self.root_index.contains(*ancestor))
            .unwrap_or(&self.repository);
        path.strip_prefix(root).ok()
    }
}
