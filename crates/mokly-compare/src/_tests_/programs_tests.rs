//! A Windows `.cmd` launcher starts the manager entry beside it.

use std::path::Path;

use crate::error::Error;
use crate::programs::{Entry, cmd_entry};

#[test]
fn a_bun_cmd_launcher_starts_the_native_bun_of_its_npm_package() {
    let directory = Path::new("C:/npm");
    let native = directory.join("node_modules/bun/bin/bun.exe");
    let script = directory.join("node_modules/npm/bin/npm-cli.js");
    let exists = |path: &Path| path == native || path == script;
    assert_eq!(
        cmd_entry("bun", directory, &exists).unwrap(),
        Entry::Native(native.clone())
    );
    assert_eq!(
        cmd_entry("npm", directory, &exists).unwrap(),
        Entry::Script(script.clone())
    );
    assert!(matches!(
        cmd_entry("bun", directory, &|_| false),
        Err(Error::UnsupportedManager)
    ));
}
