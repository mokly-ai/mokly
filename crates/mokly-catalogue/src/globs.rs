//! Safe relative POSIX glob validation and matching.

use std::collections::BTreeSet;
use std::fmt;

use globset::{Glob, GlobBuilder, GlobSet};
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::config_types::ResolvedRoot;

mod pattern;
mod validation;

/// Default source selection, independent of application layout.
const DEFAULT_GLOBS: [&str; 7] = [
    "**/*.mockup.{ts,tsx}",
    "**/*.stories.{ts,tsx,js,jsx}",
    "**/*.screen.html",
    "**/*.component.html",
    "**/*.page.html",
    "**/*.use-case.yaml",
    "**/*.md",
];

/// The source of a pattern determines its syntax and path checks.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum GlobSyntax {
    /// Configured root, folder exclusion, or watch rule.
    Posix,
    /// Pattern from a Storybook `stories` entry.
    Storybook,
    /// Glob supplied by a PostCSS directory dependency.
    Postcss,
}

/// Errors in the pattern list, its alternatives, or the compiled matcher.
#[derive(Debug, thiserror::Error)]
pub enum GlobError {
    /// The list names the same pattern twice.
    Duplicate(String),
    /// A pattern or alternative is an unsafe relative path.
    Unsafe(String),
    /// A brace group is missing its closing brace.
    UnclosedBrace(String),
    /// Storybook uses an extglob operator outside Mokly's subset.
    UnsupportedExtglob(char),
    /// A Storybook group is missing its closing parenthesis.
    UnclosedExtglob,
    /// A Storybook group cannot be expressed with glob alternatives.
    UnsupportedGroup(String),
    /// Globset rejected the pattern.
    Pattern {
        /// The authored pattern.
        pattern: String,
        /// The parser error.
        source: globset::Error,
    },
    /// Globset could not build the set of patterns.
    Set(#[from] globset::Error),
}

impl GlobError {
    /// The text of the error, as `Display` writes it: Mokly's words are
    /// fixed, and each authored pattern, Debug-quoted, each authored
    /// character, and the text of `globset` are input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Duplicate(pattern) => MessageText::from(fixed!("duplicate glob \""))
                .escaped_input(pattern, Escape::Debug)
                .fixed(fixed!("\"")),
            Self::Unsafe(pattern) => {
                MessageText::from(fixed!("not a safe relative POSIX glob: \""))
                    .escaped_input(pattern, Escape::Debug)
                    .fixed(fixed!("\""))
            }
            Self::UnclosedBrace(pattern) => MessageText::from(fixed!("unclosed brace in glob \""))
                .escaped_input(pattern, Escape::Debug)
                .fixed(fixed!("\"")),
            Self::UnsupportedExtglob(operator) => MessageText::from(fixed!("unsupported extglob "))
                .input(operator)
                .fixed(fixed!("(...)")),
            Self::UnclosedExtglob => MessageText::from(fixed!("unclosed extglob")),
            Self::UnsupportedGroup(pattern) => {
                MessageText::from(fixed!("unsupported Storybook group in glob \""))
                    .escaped_input(pattern, Escape::Debug)
                    .fixed(fixed!("\""))
            }
            Self::Pattern { pattern, source } => MessageText::from(fixed!("invalid glob \""))
                .escaped_input(pattern, Escape::Debug)
                .fixed(fixed!("\": "))
                .input(source),
            Self::Set(source) => MessageText::from(fixed!("invalid globs: ")).input(source),
        }
    }
}

/// Writes [`GlobError::text`].
impl fmt::Display for GlobError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

/// Compile grouped globs and check relative path alternatives without expansion.
/// `*` stays in one path segment and backslash escaping is off on every platform.
pub fn compile(patterns: &[impl AsRef<str>], syntax: GlobSyntax) -> Result<GlobSet, GlobError> {
    let (set, _) = compile_with_globs(patterns, syntax)?;
    Ok(set)
}

fn compile_with_globs(
    patterns: &[impl AsRef<str>],
    syntax: GlobSyntax,
) -> Result<(GlobSet, Vec<Glob>), GlobError> {
    let mut globs = Vec::with_capacity(patterns.len());
    let mut seen = BTreeSet::new();
    for pattern in patterns {
        let pattern = pattern.as_ref();
        if !seen.insert(pattern) {
            return Err(GlobError::Duplicate(pattern.into()));
        }
        if syntax != GlobSyntax::Postcss {
            validate(pattern)?;
        }
        let grouped = if syntax == GlobSyntax::Storybook && pattern.contains('(') {
            Some(pattern::compile_groups(pattern, true)?)
        } else {
            if syntax != GlobSyntax::Postcss && pattern.contains('{') {
                pattern::compile_groups(pattern, false)?;
            }
            None
        };
        let glob = match GlobBuilder::new(grouped.as_deref().unwrap_or(pattern))
            .literal_separator(true)
            .backslash_escape(false)
            .empty_alternates(grouped.is_some())
            .build()
        {
            Ok(glob) => glob,
            Err(source) => {
                return Err(GlobError::Pattern {
                    pattern: pattern.into(),
                    source,
                });
            }
        };
        globs.push(glob);
    }
    let set = GlobSet::new(&globs)?;
    Ok((set, globs))
}

/// Compile one effective root with the syntax of its configured source.
pub fn for_root(root: &ResolvedRoot) -> Result<GlobSet, GlobError> {
    let (set, _) = for_root_with_globs(root)?;
    Ok(set)
}

/// Keep the validated globs for matching paths that cannot become native paths.
pub(crate) fn for_root_with_globs(root: &ResolvedRoot) -> Result<(GlobSet, Vec<Glob>), GlobError> {
    let syntax = if root.from_storybook_main() {
        GlobSyntax::Storybook
    } else {
        GlobSyntax::Posix
    };
    match &root.input.files {
        Some(patterns) => compile_with_globs(patterns, syntax),
        None => compile_with_globs(&DEFAULT_GLOBS, syntax),
    }
}

fn validate(pattern: &str) -> Result<(), GlobError> {
    if pattern.trim().is_empty()
        || pattern.starts_with(['!', '#', '/'])
        || pattern
            .chars()
            .any(|c| c == '\\' || c == ':' || c.is_control())
        || pattern
            .split('/')
            .any(|segment| matches!(segment, "" | "." | ".."))
    {
        return Err(GlobError::Unsafe(pattern.into()));
    }
    Ok(())
}

/// Discovery directory denials apply below each explicit root only.
pub(crate) fn denied_directory(name: &str) -> bool {
    matches!(
        name,
        ".git"
            | "node_modules"
            | "dist"
            | "coverage"
            | "target"
            | "test-results"
            | "playwright-report"
            | ".context"
    )
}

#[cfg(test)]
#[path = "_tests_/globs_tests.rs"]
mod globs_tests;
