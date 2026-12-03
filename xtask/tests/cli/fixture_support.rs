//! Isolated roots for the real Mokly contract fixture generator.

use std::fs;
use std::path::Path;

use super::support::{Fixture, FixtureFactory, TemporaryFixtures, repository, success};

/// The fixture generator entry point in each temporary repository.
pub(super) const GENERATOR: &str = "xtask/scripts/mokly-fixtures.mjs";
/// Contract fixture sources and generated files in each repository.
pub(super) const FIXTURES: &str = "crates/mkc-mokly-contract/fixtures";
/// The frozen viewer client archive among the fixture sources.
const VIEWER_ARCHIVE: &str = "viewer-client.tar.gz";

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
        "catalogue-v10.json",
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
    fixture.write("package.json", "{\"private\":true,\"type\":\"module\"}\n");
    fixture.copy_tree(&format!("{FIXTURES}/src"));
    fixture.copy_tree(&format!("{FIXTURES}/moves/src"));
    fixture.copy(&format!("{FIXTURES}/index-v10-cases.json"));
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
