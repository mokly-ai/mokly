//! Injected stylesheet resolver; source access never reaches ambient files.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::delivery_record::physical_path;
use crate::error::{CssError, Result};
use crate::file_lookup::{FileLookup, Names, Selected, join};
use crate::own_package::OwnPackage;
use crate::package::{Json, Package};
use crate::package_exports::{self, Selection};
use crate::relative_import::{Place, Places};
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

/// A folder where package lookup can find the package, with its `exports` when they are read.
struct Candidate {
    base: String,
    lookup_root: String,
    exports: Option<Json>,
}

impl SourceResolver {
    fn select(&self, importer: &str, specifier: &str) -> Result<Import> {
        let (request, aliased) = self.alias(specifier);
        let found = self.lookup(importer, specifier, &request, aliased);
        // esbuild drops an end slash that is the whole rest of an aliased import.
        let target = specifier
            .strip_suffix('/')
            .and_then(|name| self.settings.aliases.get(name));
        match target {
            Some(target) if found.is_err() => self.lookup(importer, specifier, target, true),
            _ => found,
        }
    }

    /// Resolve the `request` that the aliases give for `specifier`. The file comes from the real
    /// path of the stylesheet, with the name that the written path gives for the same file.
    fn lookup(
        &self,
        importer: &str,
        specifier: &str,
        request: &str,
        aliased: bool,
    ) -> Result<Import> {
        let search = |place| self.search(importer, specifier, request, aliased, place);
        if aliased {
            return search(None);
        }
        let places = Places::of(&self.files(None), importer, request);
        if places.same {
            return search(places.written).or_else(|_| search(places.real));
        }
        let found = search(places.real)?;
        let physical =
            |import: &Import| physical_path(self.tree.as_ref(), &self.repo_root, &import.file.path);
        let named = places.written.and_then(|place| search(Some(place)).ok());
        Ok(named
            .filter(|named| physical(named) == physical(&found))
            .unwrap_or(found))
    }

    /// Look at the `place` beside the stylesheet, and then in the packages.
    fn search(
        &self,
        importer: &str,
        specifier: &str,
        request: &str,
        aliased: bool,
        place: Option<Place>,
    ) -> Result<Import> {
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
        let relative_source = if aliased {
            format!("{}/package.json", self.settings.config_directory)
                .trim_start_matches('/')
                .to_owned()
        } else {
            importer.into()
        };
        let mut last = None;
        if let Some((path, names)) = place {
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
        if request.starts_with('.') || request.starts_with('/') {
            return last.ok_or_else(|| failure(None));
        }
        let parts: Vec<_> = request.split('/').collect();
        let package_segments = if request.starts_with('@') { 2 } else { 1 };
        if parts.len() < package_segments {
            return last.ok_or_else(|| failure(None));
        }
        let package = parts[..package_segments].join("/");
        let subpath = if parts.len() == package_segments {
            ".".into()
        } else {
            format!("./{}", parts[package_segments..].join("/"))
        };
        let own = OwnPackage {
            tree: self.tree.as_ref(),
            repo_root: &self.repo_root,
            settings: &self.settings,
        };
        let owner = own.owner(&relative_source, aliased, &package);
        // As in esbuild, only the owner decides an import of its own name. Mokly does not read the
        // mappings that esbuild tries before the owner, so with one an installed file stays first.
        if owner.as_ref().is_none_or(|owner| owner.mapped) {
            let installed = lookup_roots::roots(&relative_source, &self.settings)
                .into_iter()
                .map(|root| Candidate {
                    base: format!("{root}/{package}"),
                    lookup_root: root,
                    exports: None,
                });
            let found = self.package(installed, &subpath, last.take());
            if found.is_ok() || owner.is_none() {
                return found.map_err(failure);
            }
        }
        let owner = owner.map(|owner| Candidate {
            base: owner.folder.clone(),
            lookup_root: owner.folder,
            exports: Some(owner.exports),
        });
        self.package(owner, &subpath, last).map_err(failure)
    }

    /// The file of the first folder that gives one, or `last`. The error holds the workspace
    /// package whose build is absent.
    fn package(
        &self,
        folders: impl IntoIterator<Item = Candidate>,
        subpath: &str,
        mut last: Option<Import>,
    ) -> std::result::Result<Import, Option<String>> {
        let mut missing_package = None;
        for Candidate {
            base,
            lookup_root,
            exports,
        } in folders
        {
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
            let exports = exports.or_else(|| {
                let bytes = self.tree.read(&manifest_root.join("package.json")).ok()?;
                Package::parse(&bytes)?.exports()
            });
            let Some(exports) = exports else {
                if let Some(path) = paths::inside(&base, subpath)
                    && self.reaches(&lookup_root, &path)
                    && let Some(selected) = select(&path, Names::FileOrFolder)
                {
                    return Ok(selected);
                }
                continue;
            };
            match package_exports::select(&exports, subpath, &self.settings) {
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
        last.ok_or(missing_package)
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
            return (replacement.clone() + &specifier[name.len()..], true);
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
