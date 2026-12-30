//! Find the file that a `url()` of a stylesheet names.

use crate::file_lookup::FileLookup;
use crate::import_start::{beside_real, real_name};
use crate::paths;

/// The logical name of the file that a relative path of a stylesheet names. As in esbuild, the
/// path starts from the real path of the stylesheet, also when it leaves a dependency root. The
/// file from the written path stays when it is the same file, and when the real path gives none.
/// An equal copy also stays when the real file has no asset route.
pub(crate) fn find(files: &FileLookup<'_>, stylesheet: &str, path: &str) -> Option<String> {
    let written = paths::resolve(stylesheet, path);
    let real = beside_real(files, &real_name(files, stylesheet), path, paths::resolve);
    if real == written {
        return written;
    }
    let readable = |path: &String| files.confined(path);
    let Some(real) = real.filter(readable) else {
        return written;
    };
    let stays = |written: &String| {
        files.physical(written) == files.physical(&real)
            || !paths::portable(&paths::route("assets", &real), true)
                && digest(files, written).is_some_and(|bytes| Some(bytes) == digest(files, &real))
    };
    written.filter(readable).filter(stays).or(Some(real))
}

fn digest(files: &FileLookup<'_>, path: &str) -> Option<String> {
    let file = files.repo_root.join(path);
    files.tree.digest_unretained(&file).ok()
}
