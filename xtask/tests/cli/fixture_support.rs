//! Isolated roots for the real Mokly contract fixture generator.

use std::fs;
use std::path::Path;

use serde_json::Value;
use sha2::{Digest, Sha256};

use super::support::{Fixture, FixtureFactory, TemporaryFixtures, repository, success};

/// The fixture generator entry point in each temporary repository.
pub(super) const GENERATOR: &str = "xtask/scripts/mokly-fixtures.mjs";
/// Contract fixture sources and generated files in each repository.
pub(super) const FIXTURES: &str = "crates/mkc-mokly-contract/fixtures";
/// The frozen viewer client archive among the fixture sources.
pub(super) const VIEWER_ARCHIVE: &str = "viewer-client.tar.gz";

/// Prepare the real generator and its inputs in a private repository.
pub(super) fn prepared() -> Box<dyn Fixture> {
    let fixture = TemporaryFixtures.create();
    prepare(fixture.as_ref());
    fixture
}

/// Copy the output files as bytes so each check can edit its own directory.
pub(super) fn with_output(root: &Path) -> Box<dyn Fixture> {
    let fixture = prepared();
    let destination = fixture.root().join(FIXTURES);
    for entry in fs::read_dir(root.join(FIXTURES)).unwrap() {
        let entry = entry.unwrap();
        if entry.file_type().unwrap().is_file() {
            fs::copy(entry.path(), destination.join(entry.file_name())).unwrap();
        }
    }
    fixture
}

/// Copy the generator inputs and link the built workspace tools.
pub(super) fn prepare(fixture: &dyn Fixture) {
    fixture.tools();
    fixture.link("packages", &repository().join("packages"));
    for name in [
        "export-ownership-v3.json",
        "upload-plan-v1.json",
        "catalogue.json",
    ] {
        fixture.copy(&format!("docs/protocol/fixtures/{name}"));
    }
    fixture.copy(GENERATOR);
    fixture.copy("xtask/scripts/mokly-cli-errors.mjs");
    fixture.copy("xtask/scripts/mokly-fixture-runtime.mjs");
    fixture.copy("xtask/scripts/mokly-fixture-upload.mjs");
    fixture.copy("xtask/scripts/mokly-fixture-artifacts.mjs");
    fixture.copy("xtask/scripts/mokly-fixture-normalize.mjs");
    fixture.copy("xtask/scripts/mokly-fixture-viewer.mjs");
    fixture.copy("xtask/scripts/mokly-fixture-cli.mjs");
    fixture.write("package.json", "{\"private\":true,\"type\":\"module\"}\n");
    fixture.copy_tree(&format!("{FIXTURES}/src"));
    fixture.copy_tree(&format!("{FIXTURES}/moves/src"));
    fixture.copy(&format!("{FIXTURES}/index-cases.json"));
    fixture.copy(&format!("{FIXTURES}/check-index-corpus.mjs"));
    fixture.copy(&format!("{FIXTURES}/index-corpus.mjs"));
    fs::copy(
        repository().join(FIXTURES).join(VIEWER_ARCHIVE),
        fixture.root().join(FIXTURES).join(VIEWER_ARCHIVE),
    )
    .unwrap();
}

/// Repack the frozen viewer client with another shell stylesheet.
pub(super) fn replace_frozen_stylesheet(fixture: &dyn Fixture, stylesheet: &str) {
    success(fixture.run(
        "node",
        &[
            "--input-type=module",
            "--eval",
            r#"import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import * as tar from 'tar';
const [archive, stylesheet] = process.argv.slice(1);
const directory = await mkdtemp('frozen-viewer-');
await tar.extract({ file: archive, cwd: directory, strict: true });
await writeFile(join(directory, 'shell.css'), stylesheet);
const paths = (await readdir(directory, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => relative(directory, join(entry.parentPath, entry.name)));
await tar.create({ file: archive, cwd: directory, gzip: true, portable: true }, paths);"#,
            &format!("{FIXTURES}/{VIEWER_ARCHIVE}"),
            stylesheet,
        ],
    ));
}

/// The lowercase hexadecimal SHA-256 of some bytes, as fixture inventories record it.
pub(super) fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// The shell stylesheet of the workspace viewer build that a refresh packs.
pub(super) fn workspace_stylesheet() -> Vec<u8> {
    fs::read(repository().join("packages/viewer/dist/shell.css")).unwrap()
}

/// The SHA-256 of the shell stylesheet inside the frozen viewer client.
pub(super) fn frozen_stylesheet_digest(fixture: &dyn Fixture) -> String {
    let output = fixture.run(
        "node",
        &[
            "--input-type=module",
            "--eval",
            r#"import { createHash } from 'node:crypto';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as tar from 'tar';
const directory = await mkdtemp('frozen-viewer-');
await tar.extract({ file: process.argv[1], cwd: directory, strict: true });
const stylesheet = await readFile(join(directory, 'shell.css'));
process.stdout.write(createHash('sha256').update(stylesheet).digest('hex'));"#,
            &format!("{FIXTURES}/{VIEWER_ARCHIVE}"),
        ],
    );
    let digest = String::from_utf8(output.stdout.clone()).unwrap();
    success(output);
    digest
}

/// Whether a generated ownership marker declares a file with this digest.
pub(super) fn declares(fixture: &dyn Fixture, inventory: &str, digest: &str) -> bool {
    let marker: Value =
        serde_json::from_slice(&fs::read(fixture.root().join(FIXTURES).join(inventory)).unwrap())
            .unwrap();
    marker["files"]
        .as_array()
        .unwrap()
        .iter()
        .any(|file| file["sha256"] == digest)
}
