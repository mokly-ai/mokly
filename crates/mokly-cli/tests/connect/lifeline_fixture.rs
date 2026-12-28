//! Give a checkout a page that a sidecar loads, and the npm shim as its CLI.

use std::fs;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf};

use url::Url;

/// The page prints this marker, then its PID and its parent's PID, when a sidecar loads it.
pub(super) const MARKER: &str = "lifeline-sidecar:";

/// The page module. Its top level runs in the sidecar that loads the definitions at startup.
const PAGE: &str = r#"import { definePage } from "@mokly/mokly";

process.stderr.write("@MARKER@" + JSON.stringify([process.pid, process.ppid]) + "\n");

export default definePage({
  title: "Sidecar",
  description: "",
  render() {
    return "<!doctype html><html><head><title>Sidecar</title></head><body>Sidecar</body></html>";
  },
});
"#;

/// The npm shim of the workspace, with only its native binary lookup replaced.
const SHIM: &str = r#"#!/usr/bin/env node
import { systemRuntime } from @RUNTIME@;
import { runShim } from @SHIM@;

@PRELUDE@
const runtime = systemRuntime();
process.exitCode = await runShim(process.argv.slice(2), {
  ...runtime,
  nativePackage: () => ({ version: runtime.cliPackage().version, binary: @BINARY@ }),
});
"#;

/// Write the page, and give the checkout `@mokly/mokly` without a `node_modules/.bin/mokly`.
pub(super) fn write_page_and_packages(root: &Path) {
    fs::write(
        root.join("specs/sidecar.mockup.ts"),
        PAGE.replace("@MARKER@", MARKER),
    )
    .unwrap();
    let modules = root.join("node_modules");
    fs::create_dir(&modules).unwrap();
    symlink(
        workspace().join("node_modules/@mokly"),
        modules.join("@mokly"),
    )
    .unwrap();
}

/// Make the npm shim the checkout's CLI, with the test build as its native binary.
/// Node reads the main module by its real path, so the `.mjs` name makes it an ES module.
pub(super) fn install_shim(root: &Path, home: &Path) {
    install_shim_with_prelude(root, home, "");
}

/// Install the shim with a probe that can wait for the test host.
pub(super) fn install_shim_with_prelude(root: &Path, home: &Path, prelude: &str) {
    let sources = workspace().join("packages/mokly/src");
    let module = home.join("shim/mokly.mjs");
    fs::create_dir(module.parent().unwrap()).unwrap();
    let source = SHIM
        .replace("@RUNTIME@", &specifier(&sources.join("runtime.mjs")))
        .replace("@SHIM@", &specifier(&sources.join("shim.mjs")))
        .replace("@PRELUDE@", prelude)
        .replace(
            "@BINARY@",
            &serde_json::to_string(env!("CARGO_BIN_EXE_mokly")).unwrap(),
        );
    fs::write(&module, source).unwrap();
    fs::set_permissions(&module, fs::Permissions::from_mode(0o700)).unwrap();
    let bin = root.join("node_modules/.bin");
    fs::create_dir(&bin).unwrap();
    symlink(&module, bin.join("mokly")).unwrap();
}

/// A JavaScript string literal with the file URL of a module.
fn specifier(path: &Path) -> String {
    serde_json::to_string(Url::from_file_path(path).unwrap().as_str()).unwrap()
}

fn workspace() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .unwrap()
}
