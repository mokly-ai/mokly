//! Match the public pin table with the pin files and the installed tools.

use std::path::Path;
use std::sync::Arc;

use crate::command::CommandSpec;
use crate::error::{Error, Result, reject};

use super::environment::{Environment, text};
use super::pins;

/// The public page whose table pins the public tools.
const PIN_TABLE: &str = "docs/protocol/repository-toolchains.md";
/// Public workflows that install cargo-nextest for the Rust test suites.
const NEXTEST_WORKFLOWS: [&str; 2] = [
    ".github/workflows/ci.yml",
    ".github/workflows/blacksmith-testbox.yml",
];

pub(super) struct ToolchainCheck {
    pub(super) environment: Arc<dyn Environment>,
}

#[cfg(test)]
#[path = "_tests_/toolchain_tests.rs"]
mod toolchain_tests;

impl ToolchainCheck {
    pub(super) fn check(&self) -> Result<()> {
        let environment = self.environment.as_ref();
        let pins = match pins::protocol(&text(environment, PIN_TABLE)?) {
            Ok(pins) => pins,
            Err(violations) => return Err(Error::Violations(violations)),
        };
        let mut violations = pins::rust(&text(environment, "rust-toolchain.toml")?, &pins)?;
        let node = text(environment, ".nvmrc")?;
        violations.extend(pins::compare(".nvmrc", "version", &pins.node, node.trim()));
        violations.extend(pins::package(
            Path::new("package.json"),
            &text(environment, "package.json")?,
            &pins,
        )?);
        environment
            .output(&CommandSpec::new("node").args(["xtask/scripts/node-pin.mjs", &pins.node]))?;
        violations.extend(pins::nextest_config(
            &text(environment, ".config/nextest.toml")?,
            &pins,
        )?);
        for path in NEXTEST_WORKFLOWS {
            violations.extend(pins::nextest_installs(
                path,
                &text(environment, path)?,
                &pins.nextest,
            )?);
        }
        let nextest =
            environment.output(&CommandSpec::new("cargo").args(["nextest", "--version"]))?;
        violations.extend(pins::compare(
            "cargo-nextest",
            "installed version",
            &pins.nextest,
            nextest.split_whitespace().nth(1).unwrap_or_default(),
        ));
        for (program, expected) in [("rustc", pins.rust), ("node", pins.node), ("npm", pins.npm)] {
            let output = environment.output(&CommandSpec::new(program).args(["--version"]))?;
            let actual = if program == "rustc" {
                output.split_whitespace().nth(1).unwrap_or_default()
            } else {
                output.trim().trim_start_matches('v')
            };
            violations.extend(pins::compare(
                program,
                "installed version",
                &expected,
                actual,
            ));
        }
        reject(violations)
    }
}
