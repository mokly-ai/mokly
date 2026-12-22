//! A lockfile gets the path checks unless its folder pins a manager that does
//! not read that kind of lockfile.

use std::collections::BTreeMap;

use mokly_git::identity::RepoPath;

use crate::error::{Error, Result};
use crate::local_packages::validate;

const NPM_OUTSIDE: &str = r#"{"packages":{"node_modules/ui":{"resolved":"file:../outside.tgz"}}}"#;
const PNPM_OUTSIDE: &str =
    "packages:\n  ui@1.0.0:\n    resolution: {tarball: 'file:/outside/ui.tgz'}";
const CLASSIC_OUTSIDE: &str =
    "# yarn lockfile v1\n'ui@1.0.0':\n  resolved: 'file:../outside/ui.tgz'";
const BUN_OUTSIDE: &str = r#"{"packages": {"ui": ["ui@file:../outside", {}]}}"#;

/// A Berry lockfile with a Git source, which Berry packs with its own scripts.
const BERRY_GIT: &str = "__metadata: {version: 8}\nui:\n  resolution: 'ui@https://github.com/owner/repo.git#commit=abc'";

fn check(files: &[(&str, &str)]) -> Result<()> {
    validate(
        &files
            .iter()
            .map(|(path, bytes)| (RepoPath::parse(path).unwrap(), bytes.as_bytes().to_vec()))
            .collect::<BTreeMap<_, _>>(),
    )
}

fn pin(manager: &str) -> String {
    serde_json::json!({ "packageManager": manager }).to_string()
}

#[test]
fn lockfiles_that_the_pinned_manager_does_not_read_get_no_checks() {
    for (folder, manager, name, lock) in [
        ("", "bun@1.2.0", "yarn.lock", BERRY_GIT),
        ("apps/web/", "bun@1.2.0", "yarn.lock", BERRY_GIT),
        ("", "pnpm@10.0.0", "yarn.lock", CLASSIC_OUTSIDE),
        ("", "yarn@4.18.1", "bun.lock", BUN_OUTSIDE),
        ("", "bun@1.2.0", "package-lock.json", NPM_OUTSIDE),
        ("", "pnpm@10.0.0", "npm-shrinkwrap.json", NPM_OUTSIDE),
        ("", "npm@10.9.0", "pnpm-lock.yaml", PNPM_OUTSIDE),
    ] {
        let result = check(&[
            (&format!("{folder}package.json"), &pin(manager)),
            (&format!("{folder}{name}"), lock),
        ]);
        assert!(
            result.is_ok(),
            "{folder}{name} beside {manager}: {result:?}"
        );
    }
}

#[test]
fn unpinned_folders_and_the_pinned_manager_keep_the_lockfile_checks() {
    for (manager, name, lock) in [
        ("npm@10.9.0", "package-lock.json", NPM_OUTSIDE),
        ("npm@10.9.0", "npm-shrinkwrap.json", NPM_OUTSIDE),
        ("pnpm@10.0.0", "pnpm-lock.yaml", PNPM_OUTSIDE),
        ("yarn@1.22.22", "yarn.lock", CLASSIC_OUTSIDE),
        ("bun@1.2.0", "bun.lock", BUN_OUTSIDE),
    ] {
        for manifest in ["{}".to_owned(), pin(manager)] {
            let result = check(&[("package.json", &manifest), (name, lock)]);
            assert!(
                matches!(result, Err(Error::LocalOutside { .. })),
                "{name} beside {manifest}: {result:?}"
            );
        }
    }
    let (bun, yarn) = (pin("bun@1.2.0"), pin("yarn@4.18.1"));
    for files in [
        vec![("package.json", "{}"), ("yarn.lock", BERRY_GIT)],
        vec![("package.json", yarn.as_str()), ("yarn.lock", BERRY_GIT)],
        vec![
            ("package.json", bun.as_str()),
            ("apps/web/package.json", "{}"),
            ("apps/web/yarn.lock", BERRY_GIT),
        ],
    ] {
        let result = check(&files);
        assert!(
            matches!(
                &result,
                Err(Error::InvalidInput { path })
                    if path == "ui@https://github.com/owner/repo.git#commit=abc"
            ),
            "{files:?}: {result:?}"
        );
    }
}
