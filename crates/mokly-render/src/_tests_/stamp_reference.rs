//! The whole current stamp of a tree, the reference that the stamp tests compare with.

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::input_stamp::InputStamp;
use crate::postcss_scan::Scan;

use super::{directory_files, membership};

impl InputStamp {
    /// The stamp that `tree` gives for the keys of this stamp. It names every field, so a new
    /// field does not compile until the reference reads it.
    pub(crate) fn current(&self, tree: &dyn SourceTree) -> Self {
        let Self {
            memberships,
            templates,
            template_starts,
            passed_folders,
            limited_places,
            files,
            absent,
            unretained,
            projections,
            physical,
            assets,
            identities,
            directories,
            vite_env,
            previews,
            storybook_setups,
        } = self;
        let mut result = Self {
            vite_env: vite_env.clone(),
            template_starts: template_starts.clone(),
            passed_folders: passed_folders.clone(),
            limited_places: limited_places.clone(),
            templates: templates
                .iter()
                .filter_map(|lookup| lookup.repeated(tree))
                .collect(),
            ..Self::default()
        };
        for path in previews.keys() {
            result.previews.insert(
                path.clone(),
                tree.project(path)
                    .ok()
                    .flatten()
                    .filter(|node| node.kind == FileKind::File)
                    .map(|node| node.identity),
            );
        }
        for path in storybook_setups.keys() {
            let folder = tree.directory(path).ok().flatten();
            result.storybook_setups.insert(path.clone(), folder);
        }
        for path in memberships.keys() {
            result
                .memberships
                .insert(path.clone(), membership(tree, path));
        }
        for path in files.keys() {
            if let Some(Some(selected)) = previews.get(path) {
                result
                    .files
                    .insert(path.clone(), tree.digest(selected).ok());
            } else {
                result.file(tree, path.clone());
            }
        }
        for path in absent {
            let node = tree.project(path);
            if node.is_ok_and(|node| node.is_none_or(|node| node.kind != FileKind::File)) {
                result.absent.insert(path.clone());
            }
        }
        for path in unretained.keys() {
            result
                .unretained
                .insert(path.clone(), tree.digest_unretained(path).ok());
        }
        for path in projections.keys() {
            result
                .projections
                .insert(path.clone(), tree.project(path).ok());
        }
        for path in physical.keys() {
            result
                .physical
                .insert(path.clone(), tree.physical(path).ok());
        }
        for path in assets.keys() {
            result.asset(tree, path.clone());
        }
        for path in identities.keys() {
            result.identity(tree, path.clone());
        }
        let mut scan = Scan::default();
        for (path, pattern) in directories.keys() {
            let files = directory_files(&mut scan, tree, path, pattern);
            result
                .directories
                .insert((path.clone(), pattern.clone()), files);
        }
        result
    }
}
