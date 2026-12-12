//! The branch sandbox template's Claude Code pin against the pinned agent runner.

use std::path::PathBuf;

use serde::Deserialize;

use crate::command::CommandSpec;
use crate::error::{ErrorResultExt, Result};
use crate::policy::diagnostic::Violation;

use super::build_pins::{arguments, string_constants};
use super::environment::Environment;
use super::pins::compare;

/// The runner crate whose driver offers Claude Code only at its pinned version.
const RUNNER_AGENTS: &str = "runner-agents";
/// The runner's pin, `runner_agents::CLAUDE_VERSION`, in the crate's driver.
const CLAUDE_VERSION: &str = "CLAUDE_VERSION";
/// The Dockerfile argument that names the installed Claude Code release.
const CLAUDE_CODE_VERSION: &str = "CLAUDE_CODE_VERSION";

#[derive(Deserialize)]
struct Metadata {
    packages: Vec<Package>,
}

#[derive(Deserialize)]
struct Package {
    name: String,
    manifest_path: PathBuf,
}

/// Require the template's Claude Code release to equal the pin of the locked runner.
pub(super) fn claude(
    environment: &dyn Environment,
    path: &str,
    dockerfile: &str,
) -> Result<Vec<Violation>> {
    let metadata = environment.output(&CommandSpec::new("cargo").args([
        "metadata",
        "--format-version",
        "1",
        "--locked",
    ]))?;
    let metadata: Metadata = serde_json::from_str(&metadata).context("parse cargo metadata")?;
    let runners: Vec<_> = metadata
        .packages
        .iter()
        .filter(|package| package.name == RUNNER_AGENTS)
        .collect();
    let [runner] = runners.as_slice() else {
        return Ok(vec![Violation::MissingPin(format!(
            "{RUNNER_AGENTS} package"
        ))]);
    };
    let driver = runner.manifest_path.with_file_name("src").join("driver.rs");
    let source = String::from_utf8(environment.read(&driver)?)
        .with_context(|| format!("decode {}", driver.display()))?;
    let pins = string_constants(&source, CLAUDE_VERSION);
    let [pin] = pins.as_slice() else {
        return Ok(vec![Violation::MissingPin(format!(
            "runner_agents::{CLAUDE_VERSION}"
        ))]);
    };
    let versions = arguments(dockerfile, CLAUDE_CODE_VERSION);
    let [version] = versions.as_slice() else {
        return Ok(vec![Violation::MissingPin(format!(
            "{path} {CLAUDE_CODE_VERSION}"
        ))]);
    };
    Ok(compare(path, CLAUDE_CODE_VERSION, pin, version))
}

#[cfg(test)]
#[path = "_tests_/branch_pins_tests.rs"]
mod tests;
