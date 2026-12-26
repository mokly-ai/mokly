//! Injected stylesheet resolver; source access never reaches ambient files.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::error::{CssError, Result};
use crate::file_lookup::{FileLookup, Selected};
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
        self.select(importer, specifier)
            .map(|selected| selected.path)
    }

    fn workspace_source(&self, importer: &str, specifier: &str) -> Result<Option<String>> {
        let selected = self.select(importer, specifier)?;
        Ok(selected.source.then_some(selected.path))
    }
}

impl SourceResolver {
    fn select(&self, importer: &str, specifier: &str) -> Result<Selected> {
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
        let relative = (!aliased)
            .then(|| paths::resolve(&relative_source, &specifier))
            .flatten();
        if let Some(selected) = relative.and_then(|path| self.files(None).select(&path, true)) {
            return Ok(selected);
        }
        if specifier.starts_with('.') || specifier.starts_with('/') {
            return Err(failure(None));
        }
        let parts: Vec<_> = specifier.split('/').collect();
        let package_segments = if specifier.starts_with('@') { 2 } else { 1 };
        if parts.len() < package_segments {
            return Err(failure(None));
        }
        let package = parts[..package_segments].join("/");
        let subpath = if parts.len() == package_segments {
            ".".into()
        } else {
            format!("./{}", parts[package_segments..].join("/"))
        };
        let bases = lookup_roots::roots(&relative_source, &self.settings)
            .into_iter()
            .map(|root| format!("{root}/{package}"));
        let mut missing_package = None;
        for base in bases {
            let workspace_root = self.workspace(&base);
            let manifest_root = workspace_root
                .clone()
                .unwrap_or_else(|| self.repo_root.join(&base));
            let files = self.files(workspace_root.as_deref().map(|root| (base.as_str(), root)));
            let mut file = |path: &str, folders| {
                let selected = files.select(path, folders);
                if selected.is_none() && missing_package.is_none() {
                    missing_package = files.override_hint(path, folders);
                }
                selected
            };
            let exports = self
                .tree
                .read(&manifest_root.join("package.json"))
                .ok()
                .and_then(|bytes| Package::parse(&bytes)?.exports());
            let Some(exports) = exports else {
                if let Some(path) = paths::inside(&base, &subpath)
                    && let Some(selected) = file(&path, true)
                {
                    return Ok(selected);
                }
                continue;
            };
            match package_exports::select(&exports, &subpath, &self.settings) {
                Selection::File { path, folder } => {
                    if let Some(path) = paths::resolve(&format!("{base}/package.json"), &path)
                        && let Some(selected) = file(&path, folder)
                    {
                        return Ok(selected);
                    }
                }
                Selection::Blocked => break,
                Selection::Invalid | Selection::Unmatched => {}
            }
        }
        Err(failure(missing_package))
    }

    fn files<'a>(&'a self, workspace: Option<(&'a str, &'a Path)>) -> FileLookup<'a> {
        FileLookup {
            tree: self.tree.as_ref(),
            repo_root: &self.repo_root,
            settings: &self.settings,
            workspace,
        }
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
        let node = self.tree.project(&self.repo_root.join(package)).ok()??;
        (node.kind == FileKind::Directory
            && workspace_sources::repository_path(&self.repo_root, &node.identity))
        .then_some(node.identity)
    }
}
