//! The lookups of template imports, such as ``import(`./l/${name}.js`)``. esbuild bundles each file
//! that such a lookup matches, so a new match changes the bundle.

use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::Arc;

use regex_automata::meta::Regex;

use crate::globs::denied_directory;

/// The rule of one lookup for the paths below the folder where it starts.
#[derive(Clone, Debug)]
pub struct TemplatePattern {
    expression: String,
    nested: bool,
    matcher: Option<Regex>,
}

impl TemplatePattern {
    /// The rule of a regular expression. A rule that does not compile takes no path.
    pub fn new(expression: &str, nested: bool) -> Self {
        Self {
            expression: expression.into(),
            nested,
            matcher: Regex::new(expression).ok(),
        }
    }

    /// Whether the lookup also reads the folders below its first one.
    pub fn nested(&self) -> bool {
        self.nested
    }

    /// Whether the lookup matches a file at `path` below its first folder.
    pub fn takes(&self, path: &str) -> bool {
        self.matcher
            .as_ref()
            .is_some_and(|matcher| matcher.is_match(path))
    }

    /// Bytes that a retained rule holds beside the compiled matcher.
    pub fn retained_bytes(&self) -> usize {
        let matcher = self.matcher.as_ref().map_or(0, Regex::memory_usage);
        size_of::<Self>() + self.expression.capacity() + matcher
    }
}

impl PartialEq for TemplatePattern {
    fn eq(&self, other: &Self) -> bool {
        self.expression == other.expression && self.nested == other.nested
    }
}

impl Eq for TemplatePattern {}

/// Folders that the record of a lookup leaves out below its first folder. `skipped` in
/// `packages/mokly/src/sidecar/template-evidence.ts` holds the same names.
pub fn skipped_folder(name: &str) -> bool {
    matches!(name, ".git" | "node_modules")
}

/// Folders that Serve does not watch below the first folder of a lookup.
pub fn unwatched_folder(name: &str) -> bool {
    denied_directory(name)
}

/// A folder that a template import reads, with the entries of its last bundle.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TemplateFolder {
    /// The folder where the lookup starts.
    pub start: PathBuf,
    /// The path of this folder below `start`. It is empty, or it ends with a slash.
    pub below: String,
    /// The rule of the lookup.
    pub pattern: Arc<TemplatePattern>,
    /// The names of the matched files in this folder.
    pub files: BTreeSet<String>,
    /// The names of the folders in this folder that the lookup reads too.
    pub folders: BTreeSet<String>,
}

impl TemplateFolder {
    /// Whether a file or a folder that is `name` now, or nothing, differs from the last bundle.
    pub fn differs(&self, name: &str, file: bool, folder: bool) -> bool {
        let file = file && self.pattern.takes(&format!("{}{name}", self.below));
        let folder = folder && self.pattern.nested() && !unwatched_folder(name);
        file != self.files.contains(name) || folder != self.folders.contains(name)
    }
}

#[cfg(test)]
#[path = "_tests_/template_imports_tests.rs"]
mod template_imports_tests;
