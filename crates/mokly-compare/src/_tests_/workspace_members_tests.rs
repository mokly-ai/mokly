//! A manifest gets the Yarn rules of each Yarn project that reads it: as the
//! project root, as a workspace that the project lists, or as a manifest
//! with no lockfile folder of its own below the project root.

use std::collections::BTreeMap;

use mokly_git::identity::RepoPath;

use crate::error::{Error, Result};
use crate::local_packages::validate;

const BERRY: &str = "__metadata:\n  version: 8\n";
const CLASSIC: &str = "# yarn lockfile v1\n";
const BUN: &str = r#"{"lockfileVersion": 1, "packages": {}}"#;

/// A GitHub dependency, which only the Berry rules refuse.
const GITHUB: &str = r#"{"dependencies":{"ui":"github:owner/repo"}}"#;

/// A bare relative archive, which leaves the repository only when the Classic
/// rules resolve it from the Yarn root.
const ARCHIVE: &str = r#"{"dependencies":{"ui":"../ui.tgz"}}"#;

fn check(files: &[(&str, &str)]) -> Result<()> {
    validate(
        &files
            .iter()
            .map(|(path, bytes)| (RepoPath::parse(path).unwrap(), bytes.as_bytes().to_vec()))
            .collect::<BTreeMap<_, _>>(),
    )
}

fn root(workspaces: &str) -> String {
    format!(r#"{{"workspaces":{workspaces}}}"#)
}

#[test]
fn unlisted_roots_with_their_own_lockfile_get_their_own_rules() {
    let app = [
        ("tools/app/package.json", GITHUB),
        ("tools/app/bun.lock", BUN),
    ];
    let deep = [
        ("packages/web/examples/app/package.json", GITHUB),
        ("packages/web/examples/app/bun.lock", BUN),
    ];
    for (workspaces, lock, files) in [
        (r#"["packages/*"]"#, BERRY, &app[..]),
        (
            r#"["packages/*"]"#,
            CLASSIC,
            &[
                ("tools/app/package.json", ARCHIVE),
                ("tools/app/bun.lock", BUN),
            ],
        ),
        (r#"["./packages/*"]"#, BERRY, &app),
        (r#"["packages/*"]"#, BERRY, &deep),
        (r#"["packages/*/"]"#, BERRY, &deep),
        (
            "[]",
            BERRY,
            &[
                ("apps/web/package.json", r#"{"workspaces":["../shared/*"]}"#),
                ("apps/web/yarn.lock", BERRY),
                ("tools/app/package.json", GITHUB),
                ("tools/app/bun.lock", BUN),
            ],
        ),
    ] {
        let root = root(workspaces);
        let mut all = vec![("package.json", root.as_str()), ("yarn.lock", lock)];
        all.extend_from_slice(files);
        let result = check(&all);
        assert!(result.is_ok(), "{workspaces} with {files:?}: {result:?}");
    }
}

#[test]
fn listed_workspaces_and_folders_without_a_lockfile_keep_the_yarn_rules() {
    let web = [
        ("packages/web/package.json", GITHUB),
        ("packages/web/bun.lock", BUN),
    ];
    for (workspaces, files) in [
        (r#"["packages/*"]"#, &web[..]),
        (r#"["PACKAGES/*"]"#, &web),
        (r#"["packages/{api,web}"]"#, &web),
        (r#"["tools/../packages/*"]"#, &web),
        (r#"["packages/*", "!packages/web"]"#, &web),
        (
            r#"["!!packages/*"]"#,
            &[
                ("!!packages/web/package.json", GITHUB),
                ("!!packages/web/bun.lock", BUN),
            ],
        ),
        (r#"["PACKAG~1/*"]"#, &web),
        (r#"["packages./*"]"#, &web),
        (r#"["packages /*"]"#, &web),
        (
            r#"["PÄCKAGES/*"]"#,
            &[
                ("päckages/web/package.json", GITHUB),
                ("päckages/web/bun.lock", BUN),
            ],
        ),
        (
            r#"{"packages":["packages/**"]}"#,
            &[
                ("packages/a/web/package.json", GITHUB),
                ("packages/a/web/bun.lock", BUN),
            ],
        ),
        (
            r#"["apps/*"]"#,
            &[
                ("apps/site/package.json", r#"{"workspaces":["packages/*"]}"#),
                ("apps/site/packages/web/package.json", GITHUB),
                ("apps/site/packages/web/bun.lock", BUN),
            ],
        ),
        (
            r#"["apps/*"]"#,
            &[
                ("apps/web/package.json", GITHUB),
                ("apps/web/yarn.lock", CLASSIC),
            ],
        ),
        (r#"["packages/*"]"#, &[("tools/app/package.json", GITHUB)]),
        (
            "[]",
            &[
                ("apps/web/package.json", r#"{"workspaces":["../shared/*"]}"#),
                ("apps/web/yarn.lock", BERRY),
                ("apps/shared/ui/package.json", GITHUB),
                ("apps/shared/ui/bun.lock", BUN),
            ],
        ),
        (
            "[]",
            &[
                (
                    "apps/web/package.json",
                    r#"{"workspaces":[".{.,x}/sibling"]}"#,
                ),
                ("apps/web/yarn.lock", BERRY),
                ("apps/sibling/package.json", GITHUB),
                ("apps/sibling/bun.lock", BUN),
            ],
        ),
        (
            "[]",
            &[
                ("apps/web/package.json", r#"{"workspaces":[".."]}"#),
                ("apps/web/yarn.lock", BERRY),
                ("apps/package.json", GITHUB),
                ("apps/bun.lock", BUN),
            ],
        ),
    ] {
        let root = root(workspaces);
        let mut all = vec![("package.json", root.as_str()), ("yarn.lock", BERRY)];
        all.extend_from_slice(files);
        let result = check(&all);
        assert!(
            matches!(&result, Err(Error::InvalidInput { path }) if path == "github:owner/repo"),
            "{workspaces} with {files:?}: {result:?}"
        );
    }
}
