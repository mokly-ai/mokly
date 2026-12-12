//! Build CLI, failure-sentence and sandbox template pin checks.

use semver::Version;
use serde::Deserialize;

use crate::error::{ErrorResultExt, Result};
use crate::policy::diagnostic::Violation;

use super::pins::compare;

#[derive(Deserialize)]
struct PackagePin {
    version: String,
}

/// The value of each `ARG NAME=value` line of a Dockerfile.
pub(super) fn arguments<'a>(dockerfile: &'a str, name: &str) -> Vec<&'a str> {
    dockerfile
        .lines()
        .filter_map(|line| {
            line.trim()
                .strip_prefix("ARG ")?
                .strip_prefix(name)?
                .strip_prefix('=')
        })
        .collect()
}

/// The value of each `pub const NAME: &str = "value";` of Rust source.
pub(super) fn string_constants<'a>(source: &'a str, name: &str) -> Vec<&'a str> {
    source
        .split("pub const ")
        .skip(1)
        .filter_map(|part| {
            let (declaration, value) = part.split_once('=')?;
            if declaration.split_once(':')?.0.trim() != name {
                return None;
            }
            value
                .split_once(';')?
                .0
                .trim()
                .strip_prefix('"')?
                .strip_suffix('"')
        })
        .collect()
}

/// An E2B template installs the Node release of `.nvmrc`.
pub(super) fn e2b_node(path: &str, dockerfile: &str, nvmrc: &str) -> Vec<Violation> {
    let versions = arguments(dockerfile, "NODE_VERSION");
    if versions.len() != 1 {
        return vec![Violation::MissingPin(format!("{path} NODE_VERSION"))];
    }
    compare(path, "NODE_VERSION", nvmrc.trim(), versions[0])
}

pub(super) fn mokly(package: &str, source: &str) -> Result<Vec<Violation>> {
    let pin: PackagePin = serde_json::from_str(package).context("parse cloud CLI package pin")?;
    let path = "crates/mkc-build-sandbox/src/versions.rs";
    let name = "MIN_MOKLY_VERSION";
    let values = string_constants(source, name);
    if values.len() != 1 {
        return Ok(vec![Violation::MissingPin(name.into())]);
    }
    let Ok(minimum) = Version::parse(values[0]) else {
        return Ok(compare(path, name, "exact SemVer", values[0]));
    };
    let mut violations = Vec::new();
    let version = Version::parse(&pin.version).context("parse workspace CLI version")?;
    // The floor may name the next minor release, which Release Please cuts for
    // a breaking change before 1.0. A change that needs a new CLI, such as a
    // format change, can then raise the floor before that release exists.
    let next = Version::new(version.major, version.minor + 1, 0);
    if next.cmp_precedence(&minimum).is_lt() {
        violations.extend(compare(
            "packages/mokly/package.json",
            "version",
            &format!("{minimum} or the minor release before it"),
            &pin.version,
        ));
    }
    Ok(violations)
}

/// A tagged base digest records both the immutable image and its release source.
pub(super) fn e2b_base(path: &str, source: &str) -> Vec<Violation> {
    let mut count = 0;
    let mut violations = Vec::new();
    for line in source.lines() {
        let mut parts = line.split_whitespace();
        if !parts
            .next()
            .is_some_and(|part| part.eq_ignore_ascii_case("FROM"))
        {
            continue;
        }
        count += 1;
        let mut image = parts.next().unwrap_or_default();
        if image.starts_with("--platform=") {
            image = parts.next().unwrap_or_default();
        }
        let pinned = image.split_once("@sha256:").is_some_and(|(tag, digest)| {
            tag.strip_prefix("debian:").is_some_and(|tag| {
                !tag.is_empty()
                    && tag
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
            }) && digest.len() == 64
                && digest
                    .bytes()
                    .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
        });
        if !pinned {
            violations.extend(compare(
                path,
                "FROM",
                "debian:<tag>@sha256:<64 lowercase hex>",
                image,
            ));
        }
    }
    if count == 0 {
        violations.push(Violation::MissingPin(format!("{path} FROM")));
    }
    violations
}

/// Read only the cause's own sentence, including a multi-line TypeScript value.
pub(super) fn failure_sentence(path: &str, text: &str, source: &str) -> Vec<Violation> {
    let minimum = string_constants(source, "MIN_MOKLY_VERSION");
    if minimum.len() != 1 {
        return vec![Violation::MissingPin("MIN_MOKLY_VERSION".into())];
    }
    let sentences: Vec<_> = text
        .split("unsupported-mokly-version")
        .skip(1)
        .filter_map(|part| {
            let (_, value) = part.split_once("Update `@mokly/mokly` to ")?;
            let (version, _) = value.split_once(" or later to publish.")?;
            if version.contains(['\n', '|', '"']) {
                return None;
            }
            Some(version)
        })
        .collect();
    if sentences.len() != 1 {
        return vec![Violation::MissingPin(format!(
            "{path}: unsupported-mokly-version sentence"
        ))];
    }
    compare(
        path,
        "unsupported-mokly-version sentence",
        minimum[0],
        sentences[0],
    )
}

#[cfg(test)]
#[path = "_tests_/build_pins_tests.rs"]
mod tests;
