//! Keep a copy of a package that an asset route can name.

use crate::file_lookup::{FileLookup, join};
use crate::package::Package;
use crate::{lookup_roots, paths};

/// Whether the file at `written` stays, although the real path gives the file at `real`. Both are
/// one file of one package version, with the same bytes, and no asset route can name the folder of
/// the real one, as in the store of pnpm.
pub(crate) fn stays(files: &FileLookup<'_>, written: &str, real: &str) -> bool {
    let (Some(kept), Some(refused)) = (folder(files, written), folder(files, real)) else {
        return false;
    };
    if paths::portable(&paths::route("assets", refused), true) {
        return false;
    }
    let read = |path: &str| files.tree.read(&files.repo_root.join(path)).ok();
    let version = |folder| Package::parse(&read(&join(folder, "package.json"))?)?.version();
    let version_kept = version(kept);
    version_kept.is_some() && version_kept == version(refused) && read(written) == read(real)
}

/// The folder of the installed package that holds a file.
fn folder<'a>(files: &FileLookup<'_>, file: &'a str) -> Option<&'a str> {
    const ROOT: &str = "node_modules/";
    let nearest = file.rfind(ROOT)? + ROOT.len();
    let selected = lookup_roots::root(file, files.settings).map_or(0, |root| root.len() + 1);
    let start = nearest.max(selected);
    let segments = if file[start..].starts_with('@') { 2 } else { 1 };
    let (end, _) = file[start..].match_indices('/').nth(segments - 1)?;
    Some(&file[..start + end])
}
