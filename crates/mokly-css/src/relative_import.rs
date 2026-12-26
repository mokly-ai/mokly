//! Find the place that an import names beside its stylesheet. As in esbuild, the import starts
//! from the real path of the stylesheet.

use std::path::Path;

use mokly_source_interface::tree::FileKind;

use crate::delivery_record::physical_path;
use crate::file_lookup::{FileLookup, Names};
use crate::{lookup_roots, paths};

/// A path beside a stylesheet, and what it can name.
pub(crate) type Place = (String, Names);

/// The place that an import names beside its stylesheet, from both paths of the stylesheet.
pub(crate) struct Places {
    /// The place from the real path.
    pub(crate) real: Option<Place>,
    /// The place from the written path, when it is another path.
    pub(crate) written: Option<Place>,
    /// Whether both paths lead to one place.
    pub(crate) same: bool,
}

impl Places {
    pub(crate) fn of(files: &FileLookup<'_>, importer: &str, specifier: &str) -> Self {
        let real = beside_real(files, importer, specifier);
        let written = beside(importer, specifier).filter(|path| real.as_ref() != Some(path));
        let same = match (&written, &real) {
            (Some(written), Some(real)) => same_place(files, written, real),
            _ => false,
        };
        let names = names(specifier);
        let place = |path| (path, names);
        Self {
            real: real.map(place),
            written: written.map(place),
            same,
        }
    }
}

/// As in esbuild, a path with a slash at its end names only a folder. A relative path also does
/// with a dot segment at its end.
fn names(specifier: &str) -> Names {
    match specifier.rsplit('/').next() {
        Some("") if !specifier.is_empty() => Names::Folder,
        Some("." | "..") if specifier.starts_with('.') => Names::Folder,
        _ => Names::FileOrFolder,
    }
}

/// The path that an import names beside a file. As in esbuild, it can hold empty segments.
fn beside(file: &str, specifier: &str) -> Option<String> {
    if specifier.is_empty() {
        return Some(file.into());
    }
    if specifier.starts_with('/') || specifier.contains([':', '\0']) {
        return None;
    }
    let folder = file.rsplit_once('/').map_or("", |(folder, _)| folder);
    paths::inside(folder, specifier)
}

/// The logical name of the path that an import names beside the real file of a stylesheet. Mokly
/// reads no stylesheet through a link outside `node_modules`, so another path is the real one.
fn beside_real(files: &FileLookup<'_>, importer: &str, specifier: &str) -> Option<String> {
    let file = if importer.split('/').any(|part| part == "node_modules") {
        physical_path(files.tree, files.repo_root, importer)
    } else {
        importer.into()
    };
    let Some(repository) = lookup_roots::repository_path(&file, files.settings) else {
        // In a root outside the repository, the logical name is the only one.
        return beside(&file, specifier);
    };
    let path = beside(&repository, specifier)?;
    Some(lookup_roots::logical_name(&path, files.settings))
}

/// Whether two paths reach one folder or file, and have the same names below it.
fn same_place(files: &FileLookup<'_>, written: &str, real: &str) -> bool {
    let physical = |path: &Path| {
        let path = path.to_string_lossy();
        physical_path(files.tree, files.repo_root, &path)
    };
    let (mut written, mut real) = (Path::new(written), Path::new(real));
    loop {
        if physical(written) == physical(real) || unfollowed(files, real) {
            return true;
        }
        match (written.parent(), real.parent()) {
            (Some(above), Some(real_above)) if written.file_name() == real.file_name() => {
                (written, real) = (above, real_above);
            }
            _ => return false,
        }
    }
}

/// Whether a path is a link that its tree does not follow. A Git tree gives such a link, and only
/// the written path can then reach its target.
fn unfollowed(files: &FileLookup<'_>, path: &Path) -> bool {
    let node = files.tree.project(&files.repo_root.join(path));
    matches!(node, Ok(Some(node)) if node.kind == FileKind::Symlink)
}
