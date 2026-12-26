//! Injected stylesheet resolver; source access never reaches ambient files.

use std::iter;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::error::{CssError, Result};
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

/// A resolved logical path, and whether the workspace source rule selected it.
struct Selected {
    path: String,
    source: bool,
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
        if let Some(selected) = relative.and_then(|path| self.file(&[path], true, None)) {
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
            let package = self
                .tree
                .read(&manifest_root.join("package.json"))
                .ok()
                .and_then(|bytes| Package::parse(&bytes));
            let workspace = workspace_root.as_deref().map(|root| (base.as_str(), root));
            let mut file = |paths: &[String], folders| {
                let resolved = self.file(paths, folders, workspace);
                if resolved.is_none()
                    && missing_package.is_none()
                    && let Some((base, root)) = workspace
                {
                    missing_package = paths.iter().find_map(|path| {
                        let relative = Path::new(path).strip_prefix(base).ok()?;
                        if relative.as_os_str().is_empty() {
                            return None;
                        }
                        workspace_sources::override_hint(
                            self.tree.as_ref(),
                            &self.repo_root,
                            &root.join(relative),
                            &self.settings,
                        )
                    });
                }
                resolved
            };
            let mut paths = Vec::new();
            if let Some(package) = package {
                if let Some(exports) = package.exports() {
                    match package_exports::select(&exports, &subpath, &self.settings) {
                        Selection::File { path, folder } => {
                            if let Some(path) =
                                paths::resolve(&format!("{base}/package.json"), &path)
                            {
                                let folder =
                                    folder && !self.has_manifest(&base, &manifest_root, &path);
                                if let Some(selected) = file(&[path], folder) {
                                    return Ok(selected);
                                }
                            }
                        }
                        Selection::Blocked => break,
                        Selection::Invalid | Selection::Unmatched => {}
                    }
                    continue;
                }
                if subpath == "." {
                    let manifest = format!("{base}/package.json");
                    let mains = package.mains(&self.settings).into_iter();
                    paths.extend(mains.filter_map(|main| paths::resolve(&manifest, &main)));
                }
            }
            paths.push(if subpath == "." {
                base.clone()
            } else {
                format!("{base}/{}", subpath.trim_start_matches("./"))
            });
            if let Some(selected) = file(&paths, true) {
                return Ok(selected);
            }
        }
        Err(failure(missing_package))
    }

    /// Whether a folder of a package has its own manifest. Its entry fields come before the
    /// index files. This lookup does not read them, so it cannot tell which file comes first.
    fn has_manifest(&self, base: &str, root: &Path, folder: &str) -> bool {
        Path::new(folder).strip_prefix(base).is_ok_and(|inside| {
            let file = root.join(inside).join("package.json");
            regular(self.tree.as_ref(), &file)
        })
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

    /// Select the first of `paths` that names a file, or with `folders` a folder with an index
    /// file, with the extensions that esbuild tries. When no path does, `index.css` of each
    /// path still counts for an exact export target and for settings that leave out `.css`.
    fn file(
        &self,
        paths: &[String],
        folders: bool,
        workspace: Option<(&str, &Path)>,
    ) -> Option<Selected> {
        let extensions: Vec<_> = self.settings.stylesheet_extensions().collect();
        let found = paths.iter().find_map(|path| {
            let files = extensions.iter().map(|end| format!("{path}{end}"));
            let indexes = extensions.iter().map(|end| format!("{path}/index{end}"));
            iter::once(path.clone())
                .chain(files)
                .chain(indexes.filter(|_| folders))
                .find_map(|file| self.exact(file, workspace))
        });
        if found.is_some() || (folders && extensions.contains(&".css")) {
            return found;
        }
        paths
            .iter()
            .find_map(|path| self.exact(format!("{path}/index.css"), workspace))
    }

    fn exact(&self, file: String, workspace: Option<(&str, &Path)>) -> Option<Selected> {
        let Some(target) = workspace
            .and_then(|(base, root)| Some(root.join(Path::new(&file).strip_prefix(base).ok()?)))
        else {
            return regular(self.tree.as_ref(), &self.repo_root.join(&file)).then_some(Selected {
                path: file,
                source: false,
            });
        };
        self.workspace_file(file, &target)
    }

    fn workspace_file(&self, file: String, target: &Path) -> Option<Selected> {
        let tree = self.tree.as_ref();
        let root = &self.repo_root;
        if let Some(source) = workspace_sources::source(tree, root, target, &self.settings) {
            return Some(Selected {
                path: logical(root, &source)?,
                source: true,
            });
        }
        let kept = workspace_sources::regular_file(tree, root, target)?;
        let path = if tree
            .project(&root.join(&file))
            .ok()
            .flatten()
            .is_some_and(|node| node.kind == FileKind::File && node.identity == kept)
        {
            file
        } else {
            logical(root, target)?
        };
        Some(Selected {
            path,
            source: false,
        })
    }
}

fn logical(root: &Path, file: &Path) -> Option<String> {
    let path = file.strip_prefix(root).ok()?;
    Some(path.to_string_lossy().replace('\\', "/"))
}

pub(crate) fn regular(tree: &dyn SourceTree, path: &Path) -> bool {
    matches!(tree.project(path), Ok(Some(node)) if node.kind == FileKind::File)
}
