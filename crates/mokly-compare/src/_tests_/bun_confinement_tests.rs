//! Bun lockfile and manifest paths stay in the repository.

use std::collections::BTreeMap;

use mokly_git::identity::RepoPath;

use crate::error::Error;
use crate::local_packages::validate;

fn files(entries: &[(&str, &str)]) -> BTreeMap<RepoPath, Vec<u8>> {
    entries
        .iter()
        .map(|(path, bytes)| (RepoPath::parse(path).unwrap(), bytes.as_bytes().to_vec()))
        .collect()
}

#[test]
fn bun_lockfile_paths_cannot_escape_the_repository() {
    for (path, lock) in [
        (
            "bun.lock",
            r#"{"packages": {"x": ["x@file:../outside", {}]}}"#,
        ),
        (
            "bun.lock",
            r#"{"packages": {"x": ["x@link:../outside", {}]}}"#,
        ),
        ("bun.lock", r#"{"packages": {"x": ["x@link:x", {}]}}"#),
        (
            "bun.lock",
            r#"{"packages": {"@a/x": ["@a/x@../outside.tgz", {}]}}"#,
        ),
        (
            "bun.lock",
            r#"{"packages": {"x": ["x@workspace:apps/../../outside", {}]}}"#,
        ),
        ("bun.lock", r#"{"workspaces": {"../outside": {}}}"#),
        (
            "bun.lock",
            r#"{"workspaces": {"apps/web": {"dependencies": {"x": "file:../../../outside"}}}}"#,
        ),
        (
            "bun.lock",
            r#"{"patchedDependencies": {"x@1.0.0": "../outside.patch"}}"#,
        ),
        ("bun.lock", r#"{"overrides": {"x": "file:../outside"}}"#),
        ("bun.lock", r#"{"catalog": {"x": "file:../outside"}}"#),
        (
            "bun.lock",
            r#"{"catalogs": {"tools": {"x": "link:../outside"}}}"#,
        ),
        (
            "app/bun.lock",
            r#"{"packages": {"x": ["x@file:../../outside", {}]}}"#,
        ),
    ] {
        let files = files(&[(path, lock)]);
        assert!(
            matches!(validate(&files), Err(Error::LocalOutside { .. })),
            "{path} {lock}"
        );
    }
}

#[test]
fn bun_lockfile_paths_resolve_from_the_lockfile_and_workspace_folders() {
    let lock = r#"// Bun writes JSON with trailing commas.
{
  "lockfileVersion": 1,
  "workspaces": {
    "": {"name": "app", "dependencies": {"web": "workspace:*"}},
    "apps/web": {"dependencies": {"x": "file:../../vendor/x"}},
  },
  "packages": {
    "@a/ui": ["@a/ui@1.0.0", "", {}, "sha512-abc"],
    "web": ["web@workspace:apps/web"],
    "x": ["x@file:../vendor/x", {}],
    "y": ["y@link:../vendor/y", {}],
    "z": ["z@../vendor/z.tgz", {}],
  },
}"#;
    validate(&files(&[("app/bun.lock", lock)])).unwrap();
}

#[test]
fn bun_manifest_patches_and_catalogs_cannot_escape_the_repository() {
    for manifest in [
        r#"{"patchedDependencies":{"x@1.0.0":"../outside.patch"}}"#,
        r#"{"catalog":{"x":"file:../outside"}}"#,
        r#"{"catalog":{"x":5,"y":"file:../outside"}}"#,
        r#"{"catalogs":{"tools":{"x":"file:../outside"}}}"#,
        r#"{"workspaces":{"packages":[],"catalog":{"x":"file:../outside"}}}"#,
        r#"{"workspaces":{"packages":[],"catalogs":{"tools":{"x":"link:../outside"}}}}"#,
    ] {
        let files = files(&[("package.json", manifest)]);
        assert!(
            matches!(validate(&files), Err(Error::LocalOutside { .. })),
            "{manifest}"
        );
    }
}

#[test]
fn bun_manifest_fields_of_another_shape_name_no_path() {
    for manifest in [
        r#"{"catalog":5,"catalogs":[1],"patchedDependencies":{"x@1.0.0":7}}"#,
        r#"{"catalog":{"x":{"version":"file:../outside"}}}"#,
        r#"{"catalogs":{"tools":"file:../outside"}}"#,
        r#"{"workspaces":{"packages":["apps/*"],"catalog":null}}"#,
    ] {
        validate(&files(&[("package.json", manifest)])).unwrap();
    }
}

#[test]
fn bun_lockfiles_that_do_not_parse_fall_back_and_a_byte_order_mark_parses() {
    for lock in [
        "{",
        "[]",
        r#"{"packages": {"x": "x@1.0.0"}}"#,
        r#"{"workspaces": {"": {"dependencies": {"x": 1}}}}"#,
    ] {
        let result = validate(&files(&[("app/bun.lock", lock)]));
        assert!(
            matches!(&result, Err(Error::InvalidInput { path }) if path == "app/bun.lock"),
            "{lock}"
        );
    }
    validate(&files(&[("bun.lock", "\u{feff}{\"packages\": {}}")])).unwrap();
}
