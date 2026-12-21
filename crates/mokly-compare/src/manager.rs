//! Supported package-manager dialects and exact version checks.

use std::path::{Path, PathBuf};

use crate::error::{Error, Result};
use crate::manager_classic::Configuration;
use crate::manifest;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum Manager {
    Npm,
    Pnpm,
    YarnClassic,
    YarnBerry,
    Bun,
}

impl Manager {
    pub(crate) fn program(self) -> &'static str {
        match self {
            Self::Npm => "npm",
            Self::Pnpm => "pnpm",
            Self::YarnClassic | Self::YarnBerry => "yarn",
            Self::Bun => "bun",
        }
    }

    pub(crate) fn identity(self) -> &'static str {
        match self {
            Self::Npm => "npm",
            Self::Pnpm => "pnpm",
            Self::YarnClassic => "yarn-classic",
            Self::YarnBerry => "yarn-berry",
            Self::Bun => "bun",
        }
    }

    /// Whether an executable that reports `version` installs this dialect.
    /// pnpm and Yarn accept only a plain release. Bun accepts every version
    /// from 1.2.0 in semantic-version order, because a newer Bun reads the
    /// lockfiles of an older one.
    pub(crate) fn supports(self, version: &str) -> bool {
        let major = version_major(version);
        match self {
            Self::Npm => !version.is_empty(),
            Self::Pnpm => major.is_some_and(|major| (10..=12).contains(&major)),
            Self::YarnClassic => major == Some(1),
            Self::YarnBerry => major == Some(4),
            Self::Bun => release_order(version).is_some_and(|order| order >= ([1, 2, 0], true)),
        }
    }

    /// Whether a `packageManager` pin must name the exact executable version.
    /// npm and Bun do not enforce their own pin, so Mokly reads no version
    /// from it.
    pub(crate) fn pinned(self) -> bool {
        matches!(self, Self::Pnpm | Self::YarnClassic | Self::YarnBerry)
    }
}

#[derive(Clone, Debug)]
pub(crate) struct Root {
    pub(crate) directory: String,
    pub(crate) manager: Manager,
    pub(crate) requested: Option<String>,
    pub(crate) version: String,
    pub(crate) classic: Option<Configuration>,
    pub(crate) berry_cache: Option<RepositoryPath>,
}

/// A confined repository-relative path. It joins only a private repository
/// root, so a nested install root cannot join it twice.
#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct RepositoryPath(String);

impl RepositoryPath {
    /// Confine `value` from the repository folder `parent`.
    pub(crate) fn confine(parent: &str, value: &str) -> Result<Self> {
        Ok(Self(manifest::target(parent, value)?))
    }

    /// The path inside the private copy whose repository root is `root`.
    pub(crate) fn under(&self, root: &Path) -> PathBuf {
        root.join(&self.0)
    }
}

impl Root {
    pub(crate) fn validate_version(&mut self, output: &[u8]) -> Result<()> {
        let version = match str::from_utf8(output) {
            Ok(version) => version.trim(),
            Err(_) => return Err(Error::UnsupportedVersion),
        };
        if !self.manager.supports(version)
            || self
                .requested
                .as_ref()
                .is_some_and(|requested| requested != version)
        {
            return Err(Error::UnsupportedVersion);
        }
        self.version = version.to_owned();
        Ok(())
    }
}

pub(crate) fn version_major(version: &str) -> Option<u64> {
    version_numbers(version).map(|[major, ..]| major)
}

/// The semantic-version order of `version` against a release: its release
/// numbers, then whether it is a release. A prerelease such as
/// `1.3.0-canary.5` sorts before the release of the same numbers, and a build
/// suffix after `+` does not count. A version outside the semantic-version
/// form has no order.
fn release_order(version: &str) -> Option<([u64; 3], bool)> {
    let (version, build) = split_suffix(version, '+');
    let (release, prerelease) = split_suffix(version, '-');
    if !identifiers(build) || !identifiers(prerelease) {
        return None;
    }
    Some((version_numbers(release)?, prerelease.is_none()))
}

/// The text before the first `separator` and the suffix after it, if any.
fn split_suffix(text: &str, separator: char) -> (&str, Option<&str>) {
    text.split_once(separator)
        .map_or((text, None), |(head, tail)| (head, Some(tail)))
}

/// Whether a prerelease or build suffix is a list of non-empty, dot-separated
/// identifiers of ASCII letters, digits, and hyphens. No suffix is valid.
fn identifiers(suffix: Option<&str>) -> bool {
    suffix.is_none_or(|suffix| {
        suffix.split('.').all(|identifier| {
            !identifier.is_empty()
                && identifier
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        })
    })
}

/// The numbers of a plain `major.minor.patch` release. A prerelease, a build
/// suffix, or any other form has none.
fn version_numbers(version: &str) -> Option<[u64; 3]> {
    let parts = version.split('.').collect::<Vec<_>>();
    let [major, minor, patch] = parts.as_slice() else {
        return None;
    };
    let number = |part: &str| {
        if part.is_empty() || !part.bytes().all(|byte| byte.is_ascii_digit()) {
            return None;
        }
        part.parse().ok()
    };
    Some([number(major)?, number(minor)?, number(patch)?])
}
