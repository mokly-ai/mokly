//! Find the place that an import names beside its stylesheet. As in esbuild, the import starts
//! from the real path of the stylesheet.

use std::path::Path;

use crate::delivery_record::physical_path;
use crate::file_lookup::{FileLookup, Names};
use crate::{lookup_roots, paths};

/// A path beside a stylesheet, and what it can name.
pub(crate) type Place = (String, Names);

/// The place that an import names beside its stylesheet. The second place starts from the written
/// path of a linked stylesheet, when the import leaves the linked folder.
pub(crate) fn places(
    files: &FileLookup<'_>,
    importer: &str,
    specifier: &str,
) -> (Option<Place>, Option<Place>) {
    let names = names(specifier);
    let written = beside(importer, specifier);
    let real = beside(&real_path(files, importer), specifier)
        .map(|path| lookup_roots::logical_name(&path, files.settings));
    let place = |path| (path, names);
    match (&written, &real) {
        (Some(written_path), Some(real_path)) if same_place(files, written_path, real_path) => {
            (written.map(place), None)
        }
        _ => (real.map(place), written.map(place)),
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

/// The real repository path of a stylesheet. Mokly reads no stylesheet through a link outside
/// `node_modules`, so another path is the real one.
fn real_path(files: &FileLookup<'_>, importer: &str) -> String {
    if !importer.split('/').any(|part| part == "node_modules") {
        return importer.into();
    }
    let file = physical_path(files.tree, files.repo_root, importer);
    lookup_roots::real_path(&file, files.settings)
}

/// Whether a written path is the `real` one, or reaches it below a link to a folder of it.
fn same_place(files: &FileLookup<'_>, written: &str, real: &str) -> bool {
    let (mut written, mut real) = (Path::new(written), Path::new(real));
    loop {
        let physical = || {
            let written = written.to_string_lossy();
            physical_path(files.tree, files.repo_root, &written)
        };
        if written == real || Path::new(&physical()) == real {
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
