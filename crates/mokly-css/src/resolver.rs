//! Injected stylesheet resolver; source access never reaches ambient files.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::error::{CssError, Result};
use crate::file_lookup::{FileLookup, Names, Selected, join};
use crate::own_package::OwnPackage;
use crate::package::Package;
use crate::package_exports::{self, Selection};
use crate::resolution::Resolution;
use crate::{lookup_roots, paths, workspace_sources};

/// Shared CSS resolution boundary. Sidecar adapters supply consumer settings.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ImportResolverMock))]
pub trait ImportResolver: Send + Sync {
    /// Resolve an authored import to a repository-relative logical CSS path.
    fn resolve(&self, importer: &str, specifier: &str) -> Result<String>;
    /// Resolve an import only when the workspace source rule replaces its built target.
    fn workspace_source(&self, importer: &str, specifier: &str) -> Result<Option<String>>;
    /// Whether an import used package lookup, not the folder of its importer.
    fn package_import(&self, importer: &str, specifier: &str) -> Result<bool>;
}

/// Relative CSS imports and Node-style package stylesheet entrypoints.
pub struct SourceResolver {
    /// Working or Git tree reader.
    pub tree: Arc<dyn SourceTree>,
    /// Tree-local repository root.
    pub repo_root: PathBuf,
    /// Resolution settings shared with consumer bundling.
    pub settings: Resolution,
}

impl ImportResolver for SourceResolver {
    fn resolve(&self, importer: &str, specifier: &str) -> Result<String> {
        Ok(self.select(importer, specifier)?.file.path)
    }

    fn workspace_source(&self, importer: &str, specifier: &str) -> Result<Option<String>> {
        let Import { file, .. } = self.select(importer, specifier)?;
        Ok(file.source.then_some(file.path))
    }

    fn package_import(&self, importer: &str, specifier: &str) -> Result<bool> {
        Ok(self.select(importer, specifier)?.package)
    }
}

/// The file of an import, and whether package lookup found it.
struct Import {
    file: Selected,
    package: bool,
}

impl SourceResolver {
    fn select(&self, importer: &str, specifier: &str) -> Result<Import> {
        let failure = |package| match package {
            Some(package) => CssError::WorkspaceImport {
                stylesheet: importer.into(),
                specifier: specifier.into(),
                package,
            },
            None => CssError::Import {
                stylesheet: importer.into(),
                specifier: specifier.into(),
            },
        };
        let (specifier, aliased) = self.alias(specifier);
        let relative_source = if aliased {
            format!("{}/package.json", self.settings.config_directory)
                .trim_start_matches('/')
                .to_owned()
        } else {
            importer.into()
        };
        let mut last = None;
        if !aliased && let Some((path, names)) = beside(&relative_source, &specifier) {
            let files = self.files(None);
            let import = |file| Import {
                file,
                package: false,
            };
            if let Some(file) = files.select(&path, names) {
                return Ok(import(file));
            }
            last = files.last_choice(&path).map(import);
        }
        if specifier.starts_with('.') || specifier.starts_with('/') {
            return last.ok_or_else(|| failure(None));
        }
        let parts: Vec<_> = specifier.split('/').collect();
        let package_segments = if specifier.starts_with('@') { 2 } else { 1 };
        if parts.len() < package_segments {
            return last.ok_or_else(|| failure(None));
        }
        let package = parts[..package_segments].join("/");
        let subpath = if parts.len() == package_segments {
            ".".into()
        } else {
            format!("./{}", parts[package_segments..].join("/"))
        };
        let mut missing_package = None;
        let own = OwnPackage {
            tree: self.tree.as_ref(),
            repo_root: &self.repo_root,
            settings: &self.settings,
        };
        // As in esbuild, only the holder of the importer decides an import of its own name.
        let folders = match own.folder(&relative_source, aliased, &package) {
            Some(folder) => vec![(folder.clone(), folder)],
            None => lookup_roots::roots(&relative_source, &self.settings)
                .into_iter()
                .map(|root| (format!("{root}/{package}"), root))
                .collect(),
        };
        for (base, lookup_root) in folders {
            let workspace_root = self.workspace(&base);
            let manifest_root = workspace_root
                .clone()
                .unwrap_or_else(|| self.repo_root.join(&base));
            let files = self.files(workspace_root.as_deref().map(|root| (base.as_str(), root)));
            let import = |file| Import {
                file,
                package: true,
            };
            let mut select = |path: &str, names| {
                if let Some(file) = files.select(path, names) {
                    return Some(import(file));
                }
                if last.is_none() && names != Names::ExportTarget {
                    last = files.last_choice(path).map(import);
                }
                if missing_package.is_none() {
                    missing_package = files.override_hint(path, names);
                }
                None
            };
            let exports = self
                .tree
                .read(&manifest_root.join("package.json"))
                .ok()
                .and_then(|bytes| Package::parse(&bytes)?.exports());
            let Some(exports) = exports else {
                if let Some(path) = paths::inside(&base, &subpath)
                    && self.reaches(&lookup_root, &path)
                    && let Some(selected) = select(&path, Names::FileOrFolder)
                {
                    return Ok(selected);
                }
                continue;
            };
            match package_exports::select(&exports, &subpath, &self.settings) {
                Selection::File { path, folder } => {
                    let names = if folder {
                        Names::FileOrFolder
                    } else {
                        Names::ExportTarget
                    };
                    if let Some(path) = paths::resolve(&join(&base, "package.json"), &path)
                        && let Some(selected) = select(&path, names)
                    {
                        return Ok(selected);
                    }
                }
                Selection::Blocked => break,
                Selection::Invalid | Selection::Unmatched => {}
            }
        }
        last.ok_or_else(|| failure(missing_package))
    }

    fn files<'a>(&'a self, workspace: Option<(&'a str, &'a Path)>) -> FileLookup<'a> {
        FileLookup {
            tree: self.tree.as_ref(),
            repo_root: &self.repo_root,
            settings: &self.settings,
            workspace,
        }
    }

    /// Whether a package path can name `path`. A path that leaves its lookup root names a file only
    /// when that root is a folder, as in esbuild.
    fn reaches(&self, lookup_root: &str, path: &str) -> bool {
        Path::new(path).starts_with(lookup_root) || self.folder(lookup_root).is_some()
    }

    fn alias(&self, specifier: &str) -> (String, bool) {
        if let Some((name, replacement)) = self
            .settings
            .aliases
            .iter()
            .filter(|(name, _)| {
                specifier == *name
                    || specifier
                        .strip_prefix(name.as_str())
                        .is_some_and(|rest| rest.starts_with('/'))
            })
            .max_by_key(|(name, _)| name.len())
        {
            // esbuild drops an end slash that is the whole rest of the import.
            let rest = match &specifier[name.len()..] {
                "/" => "",
                rest => rest,
            };
            return (format!("{replacement}{rest}"), true);
        }
        (specifier.into(), false)
    }
    fn workspace(&self, package: &str) -> Option<PathBuf> {
        let node = self.folder(package)?;
        workspace_sources::repository_path(&self.repo_root, &node.identity).then_some(node.identity)
    }
    fn folder(&self, path: &str) -> Option<Node> {
        let node = self.tree.project(&self.repo_root.join(path)).ok()??;
        (node.kind == FileKind::Directory).then_some(node)
    }
}

/// The path that an import names beside its importer. As in esbuild, the path can hold empty
/// segments, and with a slash or a dot segment at its end it names only a folder.
fn beside(importer: &str, specifier: &str) -> Option<(String, Names)> {
    if specifier.is_empty() {
        return Some((importer.into(), Names::FileOrFolder));
    }
    if specifier.starts_with('/') || specifier.contains([':', '\0']) {
        return None;
    }
    let folder = importer.rsplit_once('/').map_or("", |(folder, _)| folder);
    let names = match specifier.rsplit('/').next() {
        Some("" | "." | "..") => Names::Folder,
        _ => Names::FileOrFolder,
    };
    Some((paths::inside(folder, specifier)?, names))
}
