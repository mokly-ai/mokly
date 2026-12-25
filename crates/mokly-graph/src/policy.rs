//! One generation's cached public-file decisions over injected source trees.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::result;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::relative;
use mokly_catalogue::config_compiler::CompilerName;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::protection::{ProtectedBy, SourcePolicy};
use mokly_css::dependencies::PluginInput;
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::error::{Result, invalid};
use crate::public_denial::PublicDenial;
use crate::public_locations;
use crate::source_aliases::source_aliases;

/// Accepted authored closure member; membership grants no read-time exception.
#[derive(Clone, Debug)]
pub struct PublicFile {
    /// Repository-relative logical path.
    pub path: String,
    /// Confined tree-local read path.
    pub absolute: PathBuf,
}

/// Generation-scoped public eligibility boundary.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = PublicPolicyMock))]
pub trait PublicPolicy: Send + Sync {
    /// Decide once per normalized path per generation; return a portable denial.
    fn check(&self, path: &str) -> result::Result<PublicFile, PublicDenial>;
    /// Recheck live eligibility without using the generation decision cache.
    fn recheck(&self, path: &str) -> result::Result<PublicFile, PublicDenial>;
}

/// Public policy with cached accepted and rejected decisions.
pub struct FilePolicy {
    /// Source access is always injected.
    pub tree: Arc<dyn SourceTree>,
    /// Source-tree repository identity.
    pub repo_root: PathBuf,
    /// Root matches and inventoried sources, with their precedence.
    pub sources: SourcePolicy,
    /// In-repository targets that only a listed link names.
    aliases: BTreeSet<String>,
    /// Specific imported-by diagnostics, after ordinary source precedence.
    pub imported_by: BTreeMap<String, String>,
    /// Consumer plugin sources keep their own recovery message.
    pub plugin_inputs: BTreeMap<String, PluginInput>,
    /// Private dependency, package, and actual output trees.
    pub private: Vec<PathBuf>,
    vite: bool,
    decisions: Mutex<BTreeMap<String, result::Result<PublicFile, PublicDenial>>>,
}

impl FilePolicy {
    /// Construct one policy after the generation's full source inventory exists.
    /// The target of each listed source is protected too, also when its producer lists only the link.
    pub fn new(
        tree: Arc<dyn SourceTree>,
        config: &ResolvedConfig,
        sources: &[String],
        imported_by: BTreeMap<String, String>,
        output: Option<&Path>,
    ) -> Result<Self> {
        let aliases = source_aliases(tree.as_ref(), &config.repo_root, sources);
        let listed: Vec<_> = sources.iter().chain(&aliases).cloned().collect();
        let policy = match SourcePolicy::new(config, &listed) {
            Ok(policy) => policy,
            Err(source) => return Err(invalid("configuration", source.text())),
        };
        let mut private = Vec::<PathBuf>::new();
        if let Some(output) = output {
            private.push(output.into());
        }
        for root in config.package_roots() {
            if !root.is_empty() {
                private.push(config.repo_root.join(root));
            }
        }
        let identities: Vec<_> = private
            .iter()
            .filter_map(|path| tree.project(path).ok().flatten())
            .map(|node| node.identity)
            .filter(|path| path != &config.repo_root)
            .collect();
        private.extend(identities);
        Ok(Self {
            tree,
            repo_root: config.repo_root.clone(),
            sources: policy,
            aliases,
            imported_by,
            plugin_inputs: BTreeMap::new(),
            private,
            vite: match config.compiler() {
                CompilerName::Mokly => false,
                CompilerName::Vite => true,
            },
            decisions: Mutex::new(BTreeMap::new()),
        })
    }

    /// Keep each Markdown resource public when only the link of a stylesheet input resolves to it.
    /// A resource that the inventory lists itself stays protected.
    pub fn with_document_resources(mut self, entries: &[ModelEntry]) -> Self {
        for entry in entries {
            if let EntryContent::Document { resources, .. } = &entry.content {
                for path in resources {
                    if self.aliases.remove(path) {
                        self.sources.remove(path);
                    }
                }
            }
        }
        self
    }

    /// Check a stylesheet input through the same structural policy without granting public membership.
    /// The graph permits the root's own inventory listing only when it was not private before CSS collection.
    pub fn stylesheet_input(
        &self,
        path: &str,
        own_listing: bool,
    ) -> result::Result<(), PublicDenial> {
        self.decide(path, own_listing).map(|_| ())
    }

    fn resolved_denial(&self, path: &str) -> Option<ProtectedBy> {
        let resolved = self
            .tree
            .project(&self.repo_root.join(path))
            .ok()
            .flatten()
            .and_then(|node| {
                node.identity
                    .strip_prefix(&self.repo_root)
                    .ok()
                    .map(|path| path.to_string_lossy().replace('\\', "/"))
            });
        self.sources.denial(path, resolved.as_deref())
    }

    fn source_reason(&self, path: &str, cause: ProtectedBy) -> PublicDenial {
        match cause {
            ProtectedBy::RootMatch { .. } => PublicDenial::RootMatch,
            ProtectedBy::ReservedBasename => PublicDenial::Reserved,
            ProtectedBy::ListedInput => {
                if let Some(origin) = self.plugin_inputs.get(path) {
                    let relative = mokly_model::routes::relative_path(&origin.stylesheet, path);
                    let relative_file = if relative.starts_with('.') {
                        relative
                    } else {
                        format!("./{relative}")
                    };
                    if self.vite {
                        return PublicDenial::Vite {
                            stylesheet: origin.stylesheet.clone(),
                            relative_file,
                        };
                    }
                    return PublicDenial::Postcss {
                        plugin: origin.plugin.clone(),
                        stylesheet: origin.stylesheet.clone(),
                        relative_file,
                    };
                }
                let direct = self.imported_by.get(path).cloned();
                let imported = direct.or_else(|| {
                    if self.imported_by.is_empty() {
                        return None;
                    }
                    let node = self
                        .tree
                        .project(&self.repo_root.join(path))
                        .ok()
                        .flatten()?;
                    let path = node
                        .identity
                        .strip_prefix(&self.repo_root)
                        .ok()?
                        .to_string_lossy()
                        .replace('\\', "/");
                    self.imported_by.get(&path).cloned()
                });
                imported.map_or(PublicDenial::Listed, |stylesheet| PublicDenial::Imported {
                    stylesheet,
                })
            }
        }
    }

    fn decide(&self, path: &str, input_root: bool) -> result::Result<PublicFile, PublicDenial> {
        let absolute = self.repo_root.join(path);
        if let Some(reason) = public_locations::denial(path, &absolute, &self.private) {
            return Err(reason);
        }
        let initial = self.sources.denial(path, None);
        let cause = if matches!(initial, Some(ProtectedBy::RootMatch { .. })) {
            initial
        } else if initial.is_some() {
            self.resolved_denial(path).or(initial)
        } else {
            None
        };
        if let Some(cause) = cause
            && !(input_root && cause == ProtectedBy::ListedInput)
        {
            return Err(self.source_reason(path, cause));
        }
        let mut cursor = self.repo_root.clone();
        let mut final_kind = FileKind::Other;
        for part in path.split('/') {
            cursor.push(part);
            let node = match self.tree.project(&cursor) {
                Ok(Some(node)) => node,
                Ok(None) => {
                    let Some(parent) = cursor.parent() else {
                        return Err(PublicDenial::Unavailable);
                    };
                    let children = match self.tree.children(parent) {
                        Ok(children) => children,
                        Err(_) => return Err(PublicDenial::Unavailable),
                    };
                    return Err(match children.iter().find(|child| child.name == part) {
                        Some(child) if child.kind == FileKind::Symlink => PublicDenial::Symlink,
                        Some(_) => PublicDenial::Unavailable,
                        None => PublicDenial::Missing,
                    });
                }
                Err(_) => return Err(PublicDenial::Unavailable),
            };
            if node.lexical_kind == FileKind::Symlink {
                if let Some(cause) = self.resolved_denial(path) {
                    return Err(self.source_reason(path, cause));
                }
                return Err(PublicDenial::Symlink);
            }
            if !node.identity.starts_with(&self.repo_root) {
                return Err(PublicDenial::Escape);
            }
            let physical = relative(&node.identity, &self.repo_root);
            if let Some(reason) = public_locations::denial(&physical, &node.identity, &self.private)
            {
                return Err(reason);
            }
            if node.kind == FileKind::File
                && let Some(cause) = self.sources.denial(path, Some(&physical))
                && !(input_root && cause == ProtectedBy::ListedInput)
            {
                return Err(self.source_reason(path, cause));
            }
            final_kind = node.kind;
        }
        if final_kind != FileKind::File {
            return Err(PublicDenial::Unavailable);
        }
        Ok(PublicFile {
            path: path.into(),
            absolute,
        })
    }
}

impl PublicPolicy for FilePolicy {
    fn recheck(&self, path: &str) -> result::Result<PublicFile, PublicDenial> {
        self.decide(path, false)
    }
    fn check(&self, path: &str) -> result::Result<PublicFile, PublicDenial> {
        let mut decisions = self
            .decisions
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        decisions
            .entry(path.into())
            .or_insert_with(|| self.decide(path, false))
            .clone()
    }
}

#[cfg(test)]
#[path = "_tests_/policy_paths_tests.rs"]
mod policy_paths_tests;
