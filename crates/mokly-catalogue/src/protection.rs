//! Shared private-source classification, including candidates and physical aliases.

use std::collections::BTreeSet;

use globset::GlobSet;
use mokly_model::fixed;

use crate::config::relative;
use crate::config_types::ResolvedConfig;
use crate::config_validation::invalid;
use crate::discovery::SourceKind;
use crate::error::Result;
use crate::globs;

/// The first source-protection cause in the protocol's precedence order.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ProtectedBy {
    /// A configured root's source glob, even before discovery or after exclusion.
    RootMatch {
        /// Configured root index.
        root: usize,
    },
    /// Reserved source basename, independently of imports.
    ReservedBasename,
    /// A validated source-inventory input or its physical alias.
    ListedInput,
}

/// Pure, reusable source classifier. Consumers must also confine and stat their read.
pub struct SourcePolicy {
    roots: Vec<RootMatch>,
    sources: BTreeSet<String>,
}

struct RootMatch {
    configured: usize,
    stories_only: bool,
    lexical: String,
    physical: String,
    globs: GlobSet,
}

impl RootMatch {
    fn matches(&self, path: &str) -> bool {
        if self.stories_only && SourceKind::from_path(path) != SourceKind::Stories {
            return false;
        }
        [&self.lexical, &self.physical].iter().any(|directory| {
            let relative = if directory.is_empty() {
                Some(path)
            } else {
                path.strip_prefix(directory.as_str())
                    .and_then(|rest| rest.strip_prefix('/'))
            };
            relative.is_some_and(|relative| self.globs.is_match(relative))
        })
    }
}

impl SourcePolicy {
    /// Whether a child directory's name is eligible for discovery.
    pub fn searches_directory(name: &str) -> bool {
        !globs::denied_directory(name)
    }

    /// Match one configured root without widening it through another root's patterns.
    pub fn root_matches(&self, index: usize, requested: &str) -> bool {
        self.roots
            .get(index)
            .is_some_and(|root| root.matches(requested))
    }

    /// Compile each root once and index the complete private source set.
    pub fn new(config: &ResolvedConfig, sources: &[String]) -> Result<Self> {
        let mut roots = Vec::new();
        for (index, root) in config.roots.iter().enumerate() {
            let configured = root.configured_index(index);
            let globs = match globs::for_root(root) {
                Ok(globs) => globs,
                Err(reason) => {
                    let root = config.root_setting(configured);
                    return Err(invalid(
                        root.fixed(fixed!(".files: ")).append(reason.text()),
                    ));
                }
            };
            roots.push(RootMatch {
                configured,
                stories_only: root.from_storybook_main(),
                lexical: relative(&root.directory, &config.repo_root),
                physical: relative(&root.identity, &config.repo_root),
                globs,
            });
        }
        Ok(Self {
            roots,
            sources: sources.iter().cloned().collect(),
        })
    }

    /// Take one path out of the listed inputs. Its root and basename rules stay.
    pub fn remove(&mut self, path: &str) {
        self.sources.remove(path);
    }

    /// Classify both the requested path and its resolved in-repository alias.
    pub fn denial(&self, requested: &str, resolved: Option<&str>) -> Option<ProtectedBy> {
        let paths: Vec<_> = std::iter::once(requested).chain(resolved).collect();
        for root in &self.roots {
            for path in &paths {
                if root.matches(path) {
                    return Some(ProtectedBy::RootMatch {
                        root: root.configured,
                    });
                }
            }
        }
        if paths.iter().any(|path| is_reserved_source(path)) {
            return Some(ProtectedBy::ReservedBasename);
        }
        if paths.iter().any(|path| self.sources.contains(*path)) {
            return Some(ProtectedBy::ListedInput);
        }
        None
    }
}

/// Check a reserved source basename independently of discovery or imports.
pub fn is_reserved_source(path: &str) -> bool {
    let basename = path.rsplit('/').next().unwrap_or(path).to_ascii_lowercase();
    basename == "_folder.json"
        || [
            "html", "htm", "ts", "tsx", "js", "jsx", "mts", "cts", "mjs", "cjs",
        ]
        .iter()
        .any(|extension| basename.ends_with(&format!(".source.{extension}")))
}

#[cfg(test)]
#[path = "_tests_/protection_tests.rs"]
mod protection_tests;
