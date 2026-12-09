//! Match protocol pins, workspace versions, image sources, and installed tools.

use std::path::Path;
use std::sync::Arc;

use crate::command::CommandSpec;
use crate::error::{Error, Result, reject};

use super::environment::{Environment, text};
use super::{branch_pins, build_pins, pins};

/// Workflows that install cargo-nextest for the Rust test suites.
const NEXTEST_WORKFLOWS: [&str; 2] = [
    ".github/workflows/ci.yml",
    ".github/workflows/blacksmith-testbox.yml",
];
/// The E2B template of cloud builds.
const BUILD_DOCKERFILE: &str = "infra/e2b/build/e2b.Dockerfile";
/// The E2B template of branch sandboxes, which also pins Claude Code.
const BRANCH_DOCKERFILE: &str = "infra/e2b/branch/e2b.Dockerfile";

pub(super) struct ToolchainCheck {
    pub(super) environment: Arc<dyn Environment>,
}

#[cfg(test)]
#[path = "_tests_/toolchain_tests.rs"]
mod toolchain_tests;

impl ToolchainCheck {
    pub(super) fn check(&self) -> Result<()> {
        let environment = self.environment.as_ref();
        let protocol = text(environment, "docs/protocol/cloud/repository-layout.md")?;
        let pins = match pins::protocol(&protocol) {
            Ok(pins) => pins,
            Err(violations) => return Err(Error::Violations(violations)),
        };
        let mut violations = pins::rust(&text(environment, "rust-toolchain.toml")?, &pins)?;
        let node = text(environment, ".nvmrc")?;
        violations.extend(pins::compare(".nvmrc", "version", &pins.node, node.trim()));
        let build = text(environment, BUILD_DOCKERFILE)?;
        let branch = text(environment, BRANCH_DOCKERFILE)?;
        for (path, dockerfile) in [(BUILD_DOCKERFILE, &build), (BRANCH_DOCKERFILE, &branch)] {
            violations.extend(build_pins::e2b_node(path, dockerfile, &node));
            violations.extend(build_pins::e2b_base(path, dockerfile));
        }
        violations.extend(branch_pins::claude(
            environment,
            BRANCH_DOCKERFILE,
            &branch,
        )?);
        violations.extend(pins::package(
            Path::new("package.json"),
            &text(environment, "package.json")?,
            &pins,
        )?);
        environment
            .output(&CommandSpec::new("node").args(["xtask/scripts/node-pin.mjs", &pins.node]))?;
        let versions = text(environment, "crates/mkc-build-sandbox/src/versions.rs")?;
        violations.extend(build_pins::mokly(
            &text(environment, "packages/mokly/package.json")?,
            &versions,
        )?);
        for path in [
            "docs/protocol/cloud/viewer-builds.md",
            "packages/app/src/viewer/build-copy.ts",
            "docs/mockups/src/fixtures/build-copy.ts",
        ] {
            violations.extend(build_pins::failure_sentence(
                path,
                &text(environment, path)?,
                &versions,
            ));
        }
        violations.extend(pins::infrastructure(
            &text(environment, "infra/toolchains.json")?,
            &pins,
        )?);
        violations.extend(pins::nextest_config(
            &text(environment, ".config/nextest.toml")?,
            &pins,
        )?);
        for path in NEXTEST_WORKFLOWS {
            violations.extend(pins::nextest_installs(
                path,
                &text(environment, path)?,
                &pins,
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
        let terraform =
            environment.output(&CommandSpec::new("terraform").args(["version", "-json"]))?;
        violations.extend(pins::compare(
            "terraform",
            "installed version",
            &pins.terraform,
            &pins::terraform_version(&terraform)?,
        ));
        let helm = environment.output(&CommandSpec::new("helm").args([
            "version",
            "--template",
            "{{.Version}} ",
        ]))?;
        violations.extend(pins::compare(
            "helm",
            "installed version",
            &pins.helm,
            helm.trim().trim_start_matches('v'),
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
