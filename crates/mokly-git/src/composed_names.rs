//! Git's spelling of decomposed file names on macOS.

use icu_normalizer::properties::CanonicalCompositionBorrowed;

use crate::command::{DEFAULT_OUTPUT_LIMIT, ProcessMode};
use crate::error::{Error, Result};
use crate::repository::GitRepository;
use crate::tree::text;

impl GitRepository {
    /// Whether Git composes the names of its arguments and of its folder
    /// reads. Only macOS Git reads `core.precomposeUnicode`.
    pub(crate) fn composes_names(&self) -> Result<bool> {
        if !cfg!(target_os = "macos") {
            return Ok(false);
        }
        self.setting("core.precomposeUnicode")
    }

    /// The value of a true or false setting. A setting that is not set is off.
    pub(crate) fn setting(&self, name: &str) -> Result<bool> {
        match self.command_with_mode(
            ProcessMode::PlainGroup,
            &["config", "--type=bool", "--get", name],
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
/// as the angstrom sign, which Git keeps. A path that stays the same gives none.
pub(crate) fn compose(path: &str) -> Option<String> {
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
