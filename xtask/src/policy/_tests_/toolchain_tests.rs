//! The public toolchain policy rejects drift at its injected IO boundary.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::command::CommandSpec;
use crate::error::Error;
use crate::policy::diagnostic::Violation;
use crate::policy::environment::{OutputMock, ReadMock};

use super::ToolchainCheck;

const NEXTEST: &str = "nextest-version = { required = \"0.9.152\" }\n";
const WORKFLOW: &str = "jobs:\n  test:\n    steps:\n      - uses: taiki-e/install-action@fixture # v2\n        with:\n          tool: cargo-nextest@0.9.152 # pinned\n";

fn check(replacement: Option<(&str, &str)>) -> Result<(), Error> {
    let mut files: BTreeMap<String, Vec<u8>> = [
        ("docs/protocol/repository-toolchains.md", "| Rust | 1.98.0 |\n| Node | 24.21.0 |\n| npm | 11.21.0 |\n| tar | 7.5.22 |\n| cargo-nextest | 0.9.152 |\n"),
        ("rust-toolchain.toml", "[toolchain]\nchannel = '1.98.0'\ncomponents = ['rustfmt', 'clippy']\n"),
        (".nvmrc", "24.21.0\n"),
        ("package.json", r#"{"packageManager":"npm@11.21.0","devDependencies":{"tar":"7.5.22"}}"#),
        (".config/nextest.toml", NEXTEST),
        (".github/workflows/ci.yml", WORKFLOW),
        (".github/workflows/blacksmith-testbox.yml", WORKFLOW),
    ].into_iter().map(|(path, text)| (path.to_owned(), text.as_bytes().to_vec())).collect();
    if let Some((path, text)) = replacement {
        files.insert(path.to_owned(), text.as_bytes().to_vec());
    }
    let environment = Arc::new(Unimock::new((
        ReadMock
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path: &Path| {
                // Compare paths, not strings: on Windows a joined path uses `\`.
                let (_, text) = files
                    .iter()
                    .find(|(key, _)| Path::new(key) == path)
                    .unwrap();
                Ok(text.clone())
            })),
        OutputMock
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, command: &CommandSpec| {
                Ok(match command.display().as_str() {
                    "node xtask/scripts/node-pin.mjs 24.21.0" => "",
                    "rustc --version" => "rustc 1.98.0 (fixture)",
                    "node --version" => "v24.21.0",
                    "npm --version" => "11.21.0",
                    "cargo nextest --version" => {
                        "cargo-nextest 0.9.152 (fixture)\nrelease: 0.9.152"
                    }
                    other => panic!("unexpected command: {other}"),
                }
                .to_owned())
            })),
    )));
    ToolchainCheck { environment }.check()
}

#[test]
fn toolchain_stage_rejects_disagreeing_pin_files() {
    check(None).unwrap();
    let changes = [
        (".nvmrc", "24.0.0\n".into(), "version", "24.21.0"),
        (
            ".config/nextest.toml",
            NEXTEST.replace("0.9.152", "0.9.150"),
            "nextest-version.required",
            "0.9.152",
        ),
        (
            ".github/workflows/blacksmith-testbox.yml",
            WORKFLOW.replace("0.9.152", "0.9.150"),
            "cargo-nextest install",
            "0.9.152",
        ),
        (
            ".github/workflows/ci.yml",
            WORKFLOW.replace("@0.9.152", ""),
            "cargo-nextest install",
            "0.9.152",
        ),
        (
            ".github/workflows/ci.yml",
            WORKFLOW.replace("cargo-nextest@0.9.152", "\"cargo-nextest@0.9.150\""),
            "cargo-nextest install",
            "0.9.152",
        ),
    ];
    for (path, text, expected_field, expected_value) in changes {
        let Err(Error::Violations(violations)) = check(Some((path, &text))) else {
            panic!("expected a pin violation for {path}");
        };
        assert!(violations.iter().any(|violation| matches!(violation, Violation::PinMismatch {field, expected, ..} if field == expected_field && expected == expected_value)), "{path}: {violations:?}");
    }
}
