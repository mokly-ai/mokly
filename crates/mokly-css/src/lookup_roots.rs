//! Node package-directory order across authored and virtual dependency roots.

use std::mem;
use std::path::{Path, PathBuf};

use crate::resolution::Resolution;

/// Logical names of every selected dependency root after the first one.
const EXTRA_ROOTS: &str = "node_modules/.mokly-roots/";

pub(crate) fn roots(importer: &str, settings: &Resolution) -> Vec<String> {
    let logical = std::iter::once("node_modules")
        .chain(settings.dependency_roots.iter().map(String::as_str))
        .chain(settings.dependency_aliases.values().map(String::as_str))
        .filter(|root| {
            importer
                .strip_prefix(root)
                .is_some_and(|rest| rest.starts_with('/'))
        })
        .max_by_key(|root| root.len());
    let mut roots = Vec::new();
    let mut directory = Path::new(importer).parent();
    while let Some(base) = directory {
        let text = base.to_string_lossy().replace('\\', "/");
        if Some(text.as_str()) == logical {
            push(&mut roots, text.clone());
            let authored = settings
                .dependency_aliases
                .iter()
                .filter(|(_, value)| **value == text)
                .max_by_key(|(name, _)| name.len())
                .map_or(text.as_str(), |(name, _)| name.as_str());
            ancestors(
                Path::new(authored).parent().and_then(Path::parent),
                settings,
                &mut roots,
            );
            break;
        }
        if base.file_name().is_none_or(|name| name != "node_modules") {
            append(base, settings, &mut roots);
        }
        directory = base.parent();
    }
    for root in &settings.dependency_roots {
        push(&mut roots, root.clone());
    }
    roots
}
fn ancestors(mut directory: Option<&Path>, settings: &Resolution, roots: &mut Vec<String>) {
    while let Some(base) = directory {
        if base.file_name().is_none_or(|name| name != "node_modules") {
            append(base, settings, roots);
        }
        directory = base.parent();
    }
}
fn append(base: &Path, settings: &Resolution, roots: &mut Vec<String>) {
    let authored = base
        .join("node_modules")
        .to_string_lossy()
        .replace('\\', "/");
    push(
        roots,
        settings
            .dependency_aliases
            .get(&authored)
            .unwrap_or(&authored)
            .clone(),
    );
}
fn push(roots: &mut Vec<String>, root: String) {
    if !roots.contains(&root) {
        roots.push(root);
    }
}

/// The folders above a file whose manifest can hold it, nearest first, as logical names. A file
/// in a dependency root already has its logical name. Above the root come the folders of its real
/// path. A root outside the repository ends them.
pub(crate) fn enclosing(file: &str, settings: &Resolution) -> Vec<String> {
    let root = root(file, settings);
    let below = Path::new(file)
        .ancestors()
        .skip(1)
        .take_while(|folder| root.is_none_or(|root| folder.starts_with(root)))
        .map(text);
    let above = root
        .and_then(|root| settings.dependency_folders.get(root))
        .into_iter()
        .flat_map(|folder| Path::new(folder).ancestors().skip(1))
        .map(|folder| logical(&text(folder), settings));
    below.chain(above).collect()
}

/// The innermost dependency root that holds a logical name.
fn root<'a>(file: &str, settings: &'a Resolution) -> Option<&'a String> {
    settings
        .dependency_roots
        .iter()
        .filter(|root| Path::new(file).starts_with(root))
        .max_by_key(|root| root.len())
}

fn text(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

/// The logical name of a repository path in an authored dependency root.
pub(crate) fn logical(path: &str, settings: &Resolution) -> String {
    renamed(
        path,
        settings
            .dependency_aliases
            .iter()
            .map(|(authored, logical)| (authored.as_str(), logical.as_str())),
    )
}

/// The authored repository path of a logical name, or the name itself in a root that no
/// repository folder holds.
pub(crate) fn authored(path: &str, settings: &Resolution) -> String {
    renamed(
        path,
        settings
            .dependency_aliases
            .iter()
            .rev()
            .map(|(authored, logical)| (logical.as_str(), authored.as_str())),
    )
}

/// The repository path of a file, by the real folder of its dependency root. A root outside the
/// repository gives none.
pub(crate) fn repository_path(file: &str, settings: &Resolution) -> Option<String> {
    let root = settings
        .dependency_roots
        .iter()
        .chain(settings.dependency_aliases.values())
        .filter(|root| Path::new(file).starts_with(root))
        .max_by_key(|root| root.len());
    let Some(root) = root else {
        return Some(file.into());
    };
    let folder = settings.dependency_folders.get(root)?;
    Some(renamed(
        file,
        std::iter::once((root.as_str(), folder.as_str())),
    ))
}

/// The logical name of a repository path in the real or an authored folder of a dependency root.
pub(crate) fn logical_name(path: &str, settings: &Resolution) -> String {
    let real = settings
        .dependency_folders
        .iter()
        .map(|(logical, folder)| (folder.as_str(), logical.as_str()));
    let authored = settings
        .dependency_aliases
        .iter()
        .map(|(authored, logical)| (authored.as_str(), logical.as_str()));
    renamed(path, authored.chain(real))
}

fn renamed<'a>(path: &str, names: impl Iterator<Item = (&'a str, &'a str)>) -> String {
    names
        .filter_map(|(from, to)| {
            let rest = path.strip_prefix(from)?;
            (rest.is_empty() || rest.starts_with('/')).then(|| (from.len(), format!("{to}{rest}")))
        })
        .max_by_key(|(length, _)| *length)
        .map_or_else(|| path.into(), |(_, path)| path)
}

/// The authored `node_modules` folders that a package lookup from a folder reads, nearest
/// first. A dependency root outside the repository ends the lookup.
pub(crate) fn package_folders<'a>(
    directory: &'a Path,
    repo_root: &'a Path,
    settings: &'a Resolution,
) -> impl Iterator<Item = PathBuf> + 'a {
    let outside = move |folder: &Path| {
        settings
            .dependency_roots
            .iter()
            .filter(|root| root.starts_with(EXTRA_ROOTS))
            .any(|root| folder == repo_root.join(root))
    };
    let mut ended = false;
    directory
        .ancestors()
        .take_while(move |folder| folder.starts_with(repo_root))
        .take_while(move |folder| !mem::replace(&mut ended, outside(folder)))
        .filter_map(move |folder| {
            if outside(folder) {
                Some(folder.into())
            } else if folder
                .file_name()
                .is_some_and(|name| name == "node_modules")
            {
                None
            } else {
                Some(folder.join("node_modules"))
            }
        })
}
