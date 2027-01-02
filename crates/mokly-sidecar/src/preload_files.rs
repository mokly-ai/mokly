//! Which of the files that Node loads for `NODE_OPTIONS` belong to the repository, and which ones to a
//! package.

use std::ffi::OsStr;
use std::fs;
use std::path::{Component, Path, PathBuf};

use serde_json::Value;

use crate::node_options::is_absolute;

/// The path of a file below the first of these folders that holds it.
pub(super) fn relative<'a>(roots: &[&Path], file: &'a Path) -> Option<&'a Path> {
    roots.iter().find_map(|root| file.strip_prefix(root).ok())
}

/// Whether a path of the repository belongs to the installation. Yarn names the map of the packages,
/// which is a part of it too.
pub(super) fn packaged(path: &Path) -> bool {
    let packages = Component::Normal("node_modules".as_ref());
    path.components().any(|part| part == packages) || path.file_name().is_some_and(is_package_map)
}

/// The nearest manifest with a version, which is the one of the package that holds `file`.
pub(super) fn manifest(file: &Path) -> Option<PathBuf> {
    let folders = file.ancestors();
    (folders.take_while(|folder| !folder.ends_with("node_modules")))
        .map(|folder| folder.join("package.json"))
        .find(|file| package(file).is_some())
}

/// The name and the version of a package. They hold no path, so that two computers agree.
pub(super) fn package(manifest: impl AsRef<Path>) -> Option<String> {
    let manifest: Value = serde_json::from_slice(&fs::read(manifest).ok()?).ok()?;
    let part = |name| manifest[name].as_str();
    Some(format!("{}@{}", part("name")?, part("version")?))
}

/// The part of a name that is the same on each computer, when it gives a module of a package.
pub(super) fn place_in_packages(name: &str) -> Option<&str> {
    let below = name
        .rfind("node_modules")
        .map(|at| &name[at + "node_modules".len()..]);
    match below {
        Some(place) => Some(place.trim_start_matches(['/', '\\'])),
        None => (!is_absolute(name) && !name.starts_with('.')).then_some(name),
    }
}

/// The place of a name that certainly gives no file of the repository. Most projects name only tools,
/// and this answers without a Node process.
pub(super) fn tool(installation: &Path, name: &str) -> Option<PathBuf> {
    let outside = |path: &Path| {
        // `--require` also takes a name without its extension.
        let path = if path.exists() {
            path
        } else {
            path.parent().unwrap_or(path)
        };
        let file = dunce::canonicalize(path).ok()?;
        let own = file.strip_prefix(installation);
        let map = file.file_name().is_some_and(is_package_map);
        (map || own.map_or(true, packaged)).then_some(file)
    };
    if let Some(path) = address_path(name) {
        return outside(path);
    }
    if is_absolute(name) || name.starts_with('.') {
        return outside(&installation.join(name));
    }
    let segments = if name.starts_with('@') { 2 } else { 1 };
    let package: Vec<_> = name.split('/').take(segments).collect();
    let package = package.join("/");
    // A package can also name itself.
    let manifest = installation
        .ancestors()
        .find_map(|folder| fs::read(folder.join("package.json")).ok());
    let manifest: Option<Value> = manifest.and_then(|bytes| serde_json::from_slice(&bytes).ok());
    if manifest.is_some_and(|manifest| manifest["name"] == *package) {
        return None;
    }
    installation
        .ancestors()
        .map(|folder| folder.join("node_modules").join(&package))
        .find(|folder| folder.exists())
        .and_then(|folder| outside(&folder))
}

/// The path of a `file:` address without a query or an escape, which most addresses are.
fn address_path(name: &str) -> Option<&Path> {
    let path = name.strip_prefix("file://")?;
    let path = if cfg!(windows) {
        path.strip_prefix('/')?
    } else {
        path
    };
    (!path.contains(['%', '?', '#'])).then_some(Path::new(path))
}

fn is_package_map(name: &OsStr) -> bool {
    name.to_str().is_some_and(|name| name.starts_with(".pnp."))
}

#[cfg(test)]
#[path = "_tests_/preload_files_tests.rs"]
mod preload_files_tests;
