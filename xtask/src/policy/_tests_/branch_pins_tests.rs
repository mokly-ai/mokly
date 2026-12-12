//! The Claude Code pin needs exactly one runner pin and one template pin to compare.

use std::path::Path;
use std::sync::Arc;

use unimock::{Clause, MockFn, Unimock, matching};

use crate::command::CommandSpec;
use crate::policy::diagnostic::Violation;
use crate::policy::environment::{OutputMock, ReadMock};

use super::claude;

const BRANCH: &str = "infra/e2b/branch/e2b.Dockerfile";
const RUNNER: &str =
    r#"{"name":"runner-agents","manifest_path":"/runner/crates/runner-agents/Cargo.toml"}"#;
const PIN: &str = "pub const CLAUDE_VERSION: &str = \"2.1.318\";\n";
const TEMPLATE: &str = "ARG CLAUDE_CODE_VERSION=2.1.318\n";

/// Answer `cargo metadata` with a dependency graph of these packages.
fn metadata(packages: &[&str]) -> impl Clause {
    let metadata = format!(r#"{{"packages":[{}]}}"#, packages.join(","));
    OutputMock
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, command: &CommandSpec| {
            assert_eq!(
                command.display(),
                "cargo metadata --format-version 1 --locked"
            );
            Ok(metadata.clone())
        }))
}

/// Run the check; `driver` is the runner source when the graph holds one runner.
fn claude_pin(packages: &[&str], driver: Option<&'static str>, dockerfile: &str) -> Vec<Violation> {
    let environment = match driver {
        Some(driver) => Unimock::new((
            metadata(packages),
            ReadMock
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path: &Path| {
                    assert_eq!(
                        path,
                        Path::new("/runner/crates/runner-agents/src/driver.rs")
                    );
                    Ok(driver.as_bytes().to_vec())
                })),
        )),
        None => Unimock::new(metadata(packages)),
    };
    claude(&environment, BRANCH, dockerfile).unwrap()
}

#[test]
fn the_template_installs_the_claude_code_release_of_the_runner_pin() {
    assert_eq!(claude_pin(&[RUNNER], Some(PIN), TEMPLATE), []);
    assert_eq!(
        claude_pin(&[RUNNER], Some(PIN), "ARG CLAUDE_CODE_VERSION=2.1.300\n"),
        [Violation::PinMismatch {
            path: BRANCH.into(),
            field: "CLAUDE_CODE_VERSION".into(),
            expected: "2.1.318".into(),
            actual: "2.1.300".into(),
        }],
    );
}

#[test]
fn a_missing_or_ambiguous_pin_is_reported_rather_than_guessed() {
    let missing = |pin: &str| [Violation::MissingPin(pin.into())];
    assert_eq!(
        claude_pin(&[], None, TEMPLATE),
        missing("runner-agents package")
    );
    assert_eq!(
        claude_pin(&[RUNNER, RUNNER], None, TEMPLATE),
        missing("runner-agents package")
    );
    assert_eq!(
        claude_pin(
            &[RUNNER],
            Some("pub const CODEX_VERSION: &str = \"0.170.0\";\n"),
            TEMPLATE
        ),
        missing("runner_agents::CLAUDE_VERSION")
    );
    for template in [
        "",
        "ARG CLAUDE_CODE_VERSION=2.1.318\nARG CLAUDE_CODE_VERSION=2.1.318\n",
    ] {
        assert_eq!(
            claude_pin(&[RUNNER], Some(PIN), template),
            missing(&format!("{BRANCH} CLAUDE_CODE_VERSION")),
            "{template}"
        );
    }
}
