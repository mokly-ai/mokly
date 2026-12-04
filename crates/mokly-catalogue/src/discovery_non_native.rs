//! Apply discovery rules to Git names omitted from the native directory walk.

use std::collections::BTreeMap;

use globset::Glob;
use mokly_model::canonical::compare_utf16;
use mokly_model::catalogue::SourceLocation;
use mokly_model::paths::is_repository_path;
use mokly_source_interface::tree::is_native_name;
use regex_automata::meta::Regex;
use regex_automata::util::syntax;

use crate::config::relative;
use crate::config_validation::invalid;
use crate::diagnostic::{Code, Issue};
use crate::discovery_walk::Walk;
use crate::error::{CatalogueError, Result};
use crate::globs::denied_directory;

impl Walk<'_> {
    /// Record owners for matched file names without adding a native read path.
    pub(crate) fn non_native_files(
        &self,
        globs: &[Glob],
        owners: &mut BTreeMap<String, (String, usize)>,
    ) -> Result<()> {
        let mut paths = match self.tree.non_native_paths(&self.root.identity) {
            Ok(paths) => paths,
            Err(error) if error.is_vanished() => return Ok(()),
            Err(error) => {
                return Err(invalid(format!(
                    "{}: {}",
                    relative(&self.root.directory, &self.config.repo_root),
                    error.code()
                )));
            }
        };
        paths.retain(|path| match path.rsplit_once('/') {
            Some((directory, name)) => {
                self.selects_basename(name) && !self.prunes_non_native_directory(directory)
            }
            None => self.selects_basename(path),
        });
        if paths.is_empty() {
            return Ok(());
        }
        let matchers = git_matchers(globs, self.configured)?;
        let lexical_root = relative(&self.root.directory, &self.config.repo_root);
        let identity_root = relative(&self.root.identity, &self.config.repo_root);
        paths.sort_by(|a, b| compare_utf16(a, b));
        for path in paths {
            if !matchers.iter().any(|glob| glob.is_match(path.as_bytes())) {
                continue;
            }
            let identity = join_git_path(&identity_root, &path);
            if let Some((first, owner)) = owners.get(&identity) {
                self.check_owner(first, *owner)?;
                continue;
            }
            owners.insert(
                identity,
                (join_git_path(&lexical_root, &path), self.configured),
            );
        }
        Ok(())
    }

    fn prunes_non_native_directory(&self, directory: &str) -> bool {
        let parts = directory.split('/');
        if parts.clone().any(denied_directory) {
            return true;
        }
        let Some(output) = self.output else {
            return false;
        };
        let mut lexical = self.root.directory.clone();
        let mut physical = self.root.identity.clone();
        for part in parts {
            if !is_native_name(part) {
                break;
            }
            lexical.push(part);
            physical.push(part);
            if lexical == output || physical == output {
                return true;
            }
        }
        false
    }
}

fn join_git_path(root: &str, path: &str) -> String {
    if root.is_empty() {
        path.to_owned()
    } else {
        format!("{root}/{path}")
    }
}

/// Use globset's byte regex settings without its path separator conversion.
fn git_matchers(globs: &[Glob], configured: usize) -> Result<Vec<Regex>> {
    let mut builder = Regex::builder();
    builder
        .syntax(syntax::Config::new().utf8(false).dot_matches_new_line(true))
        .configure(
            Regex::config()
                .utf8_empty(false)
                .nfa_size_limit(Some(10 * (1 << 20)))
                .hybrid_cache_capacity(10 * (1 << 20)),
        );
    globs
        .iter()
        .map(|glob| match builder.build(glob.regex()) {
            Ok(matcher) => Ok(matcher),
            Err(error) => Err(invalid(format!(
                "roots[{configured}].files: invalid globs: {error}"
            ))),
        })
        .collect()
}

/// Collect invalid paths from both lists in repository path order.
pub(crate) fn validate_paths<'a>(paths: impl Iterator<Item = &'a str>) -> Result<()> {
    let mut invalid: Vec<_> = paths.filter(|path| !is_repository_path(path)).collect();
    if invalid.is_empty() {
        return Ok(());
    }
    invalid.sort_by(|a, b| compare_utf16(a, b));
    let issues = invalid
        .into_iter()
        .map(|path| Issue {
            code: Code::InvalidSourcePath,
            message: format!(
                "{path}: the path has a backslash or a colon; rename the file or its directory"
            ),
            location: Some(SourceLocation {
                path: path.into(),
                line: 0,
                column: 0,
                export: None,
            }),
            entry_path: None,
            message_has_location: true,
        })
        .collect();
    Err(CatalogueError::Invalid {
        issues,
        warnings: Vec::new(),
    })
}
