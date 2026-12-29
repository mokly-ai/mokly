//! Git's spelling of decomposed file names on macOS.

use icu_normalizer::properties::CanonicalCompositionBorrowed;

use crate::command::{DEFAULT_OUTPUT_LIMIT, ProcessMode};
use crate::error::{Error, Result};
use crate::identity::RepoPath;
use crate::repository::GitRepository;
use crate::tree::text;

impl GitRepository {
    /// The spelling that Git reports for each path, when it differs. Only
    /// macOS Git reads `core.precomposeUnicode`. With it, Git composes the
    /// names of its arguments and of its folder reads.
    pub(crate) fn composed_paths(&self, paths: &[&RepoPath]) -> Result<Vec<Option<RepoPath>>> {
        let mut composed = vec![None; paths.len()];
        if !cfg!(target_os = "macos") {
            return Ok(composed);
        }
        for (path, composed) in paths.iter().zip(&mut composed) {
            *composed = compose(path.as_str())
                .map(|path| RepoPath::parse(&path))
                .transpose()?;
        }
        if composed.iter().any(Option::is_some) && !self.precomposes_names()? {
            composed.fill(None);
        }
        Ok(composed)
    }

    fn precomposes_names(&self) -> Result<bool> {
        match self.command_with_mode(
            ProcessMode::PlainGroup,
            &["config", "--type=bool", "--get", "core.precomposeUnicode"],
            Vec::new(),
            DEFAULT_OUTPUT_LIMIT,
        ) {
            Ok(value) => Ok(text(&value)?.trim() == "true"),
            Err(Error::CommandFailed {
                status: Some(1), ..
            }) => Ok(false),
            Err(error) => Err(error),
        }
    }
}

/// Join each letter with the marks after it, as the `UTF-8-MAC` conversion of
/// Git does. Full NFC also reorders marks and replaces single characters, such
/// as the angstrom sign, which Git keeps.
fn compose(path: &str) -> Option<String> {
    if path.is_ascii() {
        return None;
    }
    let composition = CanonicalCompositionBorrowed::new();
    let mut composed = String::with_capacity(path.len());
    let mut last = None;
    for next in path.chars() {
        last = match last.map(|last| (last, composition.compose(last, next))) {
            Some((_, Some(joined))) => Some(joined),
            Some((last, None)) => {
                composed.push(last);
                Some(next)
            }
            None => Some(next),
        };
    }
    composed.extend(last);
    (composed != path).then_some(composed)
}

#[cfg(test)]
#[path = "_tests_/composed_names_tests.rs"]
mod composed_names_tests;
