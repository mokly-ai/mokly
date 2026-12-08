//! Shared preview workflow parser, aggregate runner and step runner.

use std::collections::BTreeSet;
use std::fs;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::Path;
use std::process::{Command, Output};

use serde_json::Value;
use tempfile::{TempDir, tempdir};

use super::super::support::repository;

pub(super) fn workflow() -> Value {
    let source = fs::read_to_string(repository().join(".github/workflows/preview.yml")).unwrap();
    serde_saphyr::from_str(&source).unwrap()
}

/// Run the `Preview required` gate and answer whether it passed.
///
/// Every caller must supply exactly the variables the gate step declares in
/// its `env`, so a removed input or a new required one cannot pass silently.
pub(crate) fn run_preview_gate(inputs: &[(&str, &str)]) -> bool {
    let source = workflow();
    let step = &source["jobs"]["required"]["steps"][0];
    let declared: BTreeSet<&str> = step["env"]
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    let supplied: BTreeSet<&str> = inputs.iter().map(|(name, _)| *name).collect();
    assert_eq!(supplied.len(), inputs.len(), "duplicate gate input");
    assert_eq!(supplied, declared, "gate inputs must match its step env");
    Command::new("bash")
        .args(["-euc", step["run"].as_str().unwrap()])
        .envs(inputs.iter().copied())
        .status()
        .unwrap()
        .success()
}

/// Return the step of `job` that has the given name.
pub(super) fn named_step<'a>(job: &'a Value, name: &str) -> &'a Value {
    job["steps"]
        .as_array()
        .unwrap()
        .iter()
        .find(|step| step["name"] == name)
        .unwrap_or_else(|| panic!("missing step {name}"))
}

/// Replace each `${{ expression }}` in `value` with its test value.
///
/// An expression without a test value fails the test, so a new workflow input
/// cannot reach a script unchecked.
pub(super) fn resolve(value: &str, values: &[(&str, &str)]) -> String {
    let mut resolved = String::new();
    let mut rest = value;
    while let Some(start) = rest.find("${{") {
        let end = rest[start..].find("}}").map(|end| start + end).unwrap();
        let expression = rest[start + 3..end].trim();
        let (_, replacement) = values
            .iter()
            .find(|(name, _)| *name == expression)
            .unwrap_or_else(|| panic!("no test value for {expression}"));
        resolved.push_str(&rest[..start]);
        resolved.push_str(replacement);
        rest = &rest[end + 2..];
    }
    resolved + rest
}

/// The step's own `env`, with every expression resolved.
pub(super) fn step_env(step: &Value, values: &[(&str, &str)]) -> Vec<(String, String)> {
    step["env"]
        .as_object()
        .unwrap()
        .iter()
        .map(|(name, value)| (name.clone(), resolve(value.as_str().unwrap(), values)))
        .collect()
}

/// A scratch checkout whose `infra` and `scripts` link to the repository.
pub(super) fn workspace() -> TempDir {
    let directory = tempdir().unwrap();
    for name in ["infra", "scripts"] {
        symlink(repository().join(name), directory.path().join(name)).unwrap();
    }
    fs::create_dir(directory.path().join("bin")).unwrap();
    directory
}

/// Put an executable stand-in for `name` on the workspace `bin` path.
pub(super) fn stub(workspace: &Path, name: &str, body: &str) {
    let path = workspace.join("bin").join(name);
    fs::write(&path, format!("#!/usr/bin/env bash\n{body}")).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
}

/// Run a step's shell in the workspace with the stand-ins first on `PATH`.
pub(super) fn run_step(step: &Value, workspace: &Path, env: &[(String, String)]) -> Output {
    let path = format!(
        "{}:{}",
        workspace.join("bin").display(),
        std::env::var("PATH").unwrap()
    );
    Command::new("bash")
        .args(["-euc", step["run"].as_str().unwrap()])
        .current_dir(workspace)
        .env_clear()
        .env("PATH", path)
        .env("TMPDIR", workspace)
        .envs(env.iter().map(|(name, value)| (name, value)))
        .output()
        .unwrap()
}
