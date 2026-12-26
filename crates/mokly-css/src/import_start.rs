//! Find where a reference of a stylesheet starts. As in esbuild, it starts from the real path of
//! the stylesheet.

use std::path::Path;

use mokly_source_interface::tree::FileKind;

use crate::file_lookup::{FileLookup, Names};
use crate::{lookup_roots, paths};

/// A path beside a stylesheet, and what it can name.
type Place = (String, Names);

/// Where the lookup of an import starts.
pub(crate) struct Start {
    /// The logical name of the file whose folders hold the packages.
    pub(crate) file: String,
    /// The places beside the stylesheet, in the lookup order.
    pub(crate) places: Vec<Place>,
}

/// The starts of an import from both paths of its stylesheet.
pub(crate) struct Starts {
    pub(crate) real: Start,
    /// The start from the written path, when it can give another name.
    pub(crate) written: Option<Start>,
}

impl Starts {
    pub(crate) fn of(files: &FileLookup<'_>, importer: &str, specifier: &str) -> Self {
        let names = names(specifier);
        let start = |file, places: [Option<String>; 2]| Start {
            file,
            places: places
                .into_iter()
                .flatten()
                .map(|path| (path, names))
                .collect(),
        };
        let file = real_name(files, importer);
        let real = beside_real(files, &file, specifier, beside);
        let written = beside(importer, specifier).filter(|path| real.as_ref() != Some(path));
        if written.is_none() && file == importer {
            return Self {
                real: start(file, [real, None]),
                written: None,
            };
        }
        // One place can have a link on its real path that Mokly does not follow.
        let same = match (&written, &real) {
            (Some(written), Some(real)) if same_place(files, written, real) => Some(written),
            _ => None,
        };
        Self {
            real: start(file, [same.cloned(), real.clone()]),
            written: Some(start(importer.into(), [written.or(real), None])),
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

/// The logical name of the real file of a stylesheet. Mokly reads no stylesheet through a link
/// outside `node_modules`, so another path is the real one.
pub(crate) fn real_name(files: &FileLookup<'_>, importer: &str) -> String {
    if importer.split('/').any(|part| part == "node_modules") {
        files.physical(importer)
    } else {
        importer.into()
    }
}

/// The logical name of the path that a reference names beside a real file. `join` reads the
/// reference from the path of the file.
pub(crate) fn beside_real(
    files: &FileLookup<'_>,
    file: &str,
    reference: &str,
    join: fn(&str, &str) -> Option<String>,
) -> Option<String> {
    let Some(repository) = lookup_roots::repository_path(file, files.settings) else {
        // A root outside the repository has only its logical name, and nothing above it.
        let root = |path: &str| lookup_roots::root(path, files.settings).cloned();
        return join(file, reference).filter(|path| root(path) == root(file));
    };
    let path = join(&repository, reference)?;
    Some(lookup_roots::logical_name(&path, files.settings))
}

/// Whether two paths reach one folder or file, and have the same names below it.
fn same_place(files: &FileLookup<'_>, written: &str, real: &str) -> bool {
    let physical = |path: &Path| files.physical(&path.to_string_lossy());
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
