//! Typed CI workflow contracts and failing configuration fixtures.

use std::collections::BTreeMap;

use serde::Deserialize;

#[derive(Deserialize)]
struct Workflow {
    on: BTreeMap<String, Option<Event>>,
    permissions: BTreeMap<String, String>,
    concurrency: Concurrency,
    jobs: BTreeMap<String, Job>,
}

#[derive(Deserialize)]
struct Concurrency {
    group: String,
    #[serde(rename = "cancel-in-progress")]
    cancel_in_progress: bool,
}

#[derive(Deserialize)]
struct Event {
    branches: Vec<String>,
}

#[derive(Deserialize)]
struct Job {
    name: String,
    #[serde(rename = "if")]
    condition: Option<String>,
    #[serde(default)]
    needs: Vec<String>,
    #[serde(default)]
    permissions: BTreeMap<String, String>,
    steps: Vec<Step>,
}

#[derive(Deserialize)]
struct Step {
    uses: Option<String>,
    run: Option<String>,
    #[serde(rename = "if")]
    condition: Option<String>,
    #[serde(default)]
    with: Parameters,
    #[serde(default)]
    env: BTreeMap<String, String>,
}

/// The jobs that read the Actions API: the timing report and the wait of
/// `Required CI` for the private CI run.
const ACTIONS_READERS: [&str; 2] = ["required", "timing"];

#[derive(Default, Deserialize)]
struct Parameters {
    #[serde(rename = "fetch-depth")]
    fetch_depth: Option<u16>,
    #[serde(rename = "node-version-file")]
    node_version_file: Option<String>,
    key: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub(super) enum Violation {
    Trigger,
    Permissions,
    Concurrency,
    ActionPin,
    RequiredGate,
    Toolchains,
    CheckCommand,
    NpmCachePath,
    JobPermissions,
    ShellInterpolation,
    SecretName,
}

pub(super) fn validate(text: &str) -> Vec<Violation> {
    let workflow: Workflow = serde_saphyr::from_str(text).unwrap();
    let mut violations = Vec::new();
    if !workflow.on.contains_key("pull_request")
        || !workflow
            .on
            .get("push")
            .and_then(Option::as_ref)
            .is_some_and(|event| event.branches == ["main"])
    {
        violations.push(Violation::Trigger);
    }
    if workflow.permissions.get("contents").map(String::as_str) != Some("read") {
        violations.push(Violation::Permissions);
    }
    // A push of a Release Please merge keeps its own group, so that a later
    // push to main cannot cancel the run that release preparation uses.
    if workflow.concurrency.group
        != "ci-${{ github.workflow }}-${{ github.event.pull_request.number || (github.event_name == 'push' && startsWith(github.event.head_commit.message, 'chore(main): release ') && github.sha) || github.ref }}"
        || !workflow.concurrency.cancel_in_progress
    {
        violations.push(Violation::Concurrency);
    }
    let check = &workflow.jobs["check"];
    if !check.steps.iter().any(|step| {
        step.uses
            .as_deref()
            .is_some_and(|action| action.starts_with("actions/cache/restore@"))
            && step
                .with
                .key
                .as_deref()
                .is_some_and(|key| key.ends_with("-${{ hashFiles('package-lock.json') }}"))
    }) {
        violations.push(Violation::NpmCachePath);
    }
    for (id, job) in &workflow.jobs {
        for (permission, value) in &job.permissions {
            let allowed = value == "read"
                && (permission == "contents"
                    || (permission == "actions" && ACTIONS_READERS.contains(&id.as_str())));
            if !allowed {
                violations.push(Violation::JobPermissions);
            }
        }
        for step in &job.steps {
            if let Some(action) = &step.uses
                && !action.split_once('@').is_some_and(|(_, sha)| {
                    sha.len() == 40 && sha.bytes().all(|b| b.is_ascii_hexdigit())
                })
            {
                violations.push(Violation::ActionPin);
            }
            // A run step reads each expression through env, never inline.
            if step.run.as_deref().is_some_and(|run| run.contains("${{")) {
                violations.push(Violation::ShellInterpolation);
            }
        }
    }
    if text
        .lines()
        .filter(|line| line.contains("secrets."))
        .any(|line| !secret_reference(line))
    {
        violations.push(Violation::SecretName);
    }
    let required = &workflow.jobs["required"];
    if required.name != "Required CI"
        || required.condition.as_deref() != Some("${{ always() }}")
        || required.needs
            != [
                "profile",
                "repository",
                "viewer",
                "browser",
                "native",
                "static-delivery",
                "check",
            ]
        || !required.steps.iter().any(|step| {
            step.run.as_deref().is_some_and(|run| {
                [
                    "CHECK_RESULT",
                    "PROFILE_RESULT",
                    "REPOSITORY_RESULT",
                    "VIEWER_RESULT",
                    "BROWSER_RESULT",
                    "NATIVE_RESULT",
                    "STATIC_DELIVERY_RESULT",
                ]
                .iter()
                .all(|name| run.contains(&format!("test \"${name}\" = success")))
            }) && step.env.get("CHECK_RESULT").map(String::as_str)
                == Some("${{ needs.check.result }}")
        })
    {
        violations.push(Violation::RequiredGate);
    }
    if !check
        .steps
        .iter()
        .any(|step| step.with.fetch_depth == Some(0))
        || !check
            .steps
            .iter()
            .any(|step| step.with.node_version_file.as_deref() == Some(".nvmrc"))
        || !check.steps.iter().any(|step| {
            step.run.as_deref()
                == Some(
                    "if ! rustup toolchain install; then sleep 60; rustup toolchain install; fi",
                )
        })
        || !check.steps.iter().any(|step| {
            step.run
                .as_deref()
                .is_some_and(|run| run.contains("npm install --global npm@11.21.0"))
        })
        || !check.steps.iter().any(|step| {
            step.condition.as_deref() == Some("matrix.rust_cache")
                && step.uses.as_deref()
                    == Some("Swatinem/rust-cache@d1527c8f67ef9af357290475d4af4b0fab8f12e0")
        })
    {
        violations.push(Violation::Toolchains);
    }
    if !check.steps.iter().any(|step| {
        step.run
            .as_deref()
            .is_some_and(|run| run.contains("cargo xtask check --suite \"$XTASK_COMMAND\""))
    }) {
        violations.push(Violation::CheckCommand);
    }
    violations
}

/// Whether a line that names a secret names one secret by its plain name, as
/// `NAME: ${{ secrets.NAME }}`.
fn secret_reference(line: &str) -> bool {
    line.split_once(':')
        .map(|(_, value)| value.trim())
        .and_then(|value| value.strip_prefix("${{ secrets."))
        .and_then(|value| value.strip_suffix(" }}"))
        .is_some_and(|name| {
            !name.is_empty()
                && name
                    .bytes()
                    .all(|byte| byte.is_ascii_uppercase() || byte.is_ascii_digit() || byte == b'_')
        })
}
