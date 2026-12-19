//! Bun roots, their versions, and the Bun inputs that keep the fallback tier.

use std::collections::BTreeMap;

use mokly_git::identity::RepoPath;

use crate::error::Error;
use crate::inputs::Inputs;
use crate::manager::Manager;
use crate::manager_plan::roots;

const LOCK: &str = r#"{"lockfileVersion": 1, "workspaces": {"": {"name": "app"}}, "packages": {}}"#;

/// A Yarn Berry lockfile, which uses Plug'n'Play when no `.yarnrc.yml` sets a linker.
const BERRY: &str = "__metadata:\n  version: 8\n";

fn inputs(files: &[(&str, &str)]) -> Inputs {
    Inputs {
        files: files
            .iter()
            .map(|(path, bytes)| (RepoPath::parse(path).unwrap(), bytes.as_bytes().to_vec()))
            .collect(),
        objects: BTreeMap::new(),
    }
}

#[test]
fn a_bun_lockfile_selects_bun_only_after_npm_pnpm_and_yarn_lockfiles() {
    for (other, manager) in [
        (None, Manager::Bun),
        (Some(("bun.lockb", "binary")), Manager::Bun),
        (Some(("package-lock.json", "{}")), Manager::Npm),
        (
            Some(("pnpm-lock.yaml", "lockfileVersion: '9.0'")),
            Manager::Pnpm,
        ),
        (
            Some(("yarn.lock", "# yarn lockfile v1")),
            Manager::YarnClassic,
        ),
    ] {
        let mut files = vec![("package.json", "{}"), ("bun.lock", LOCK)];
        files.extend(other);
        let selected = roots(&inputs(&files), &[]).unwrap();
        assert_eq!(selected.len(), 1, "{other:?}");
        assert_eq!(selected[0].manager, manager, "{other:?}");
    }
    let unpinned = inputs(&[
        ("package.json", "{}"),
        ("bun.lock", LOCK),
        ("yarn.lock", BERRY),
    ]);
    assert!(matches!(roots(&unpinned, &[]), Err(Error::YarnPnp)));
}

#[test]
fn a_pin_selects_its_manager_before_other_lockfiles_and_a_bun_pin_compares_no_version() {
    let base = inputs(&[
        ("package.json", r#"{"packageManager":"bun@1.1.0"}"#),
        ("package-lock.json", "{}"),
        ("bun.lock", LOCK),
    ]);
    let mut root = roots(&base, &[]).unwrap().remove(0);
    assert_eq!(root.manager, Manager::Bun);
    root.validate_version(b"1.2.0\n").unwrap();
    assert_eq!(root.version, "1.2.0");
    for (pin, others, manager) in [
        ("bun@1.2.0", vec![("yarn.lock", BERRY)], Manager::Bun),
        (
            "bun@1.2.0",
            vec![("yarn.lock", BERRY), (".yarnrc.yml", "nodeLinker: pnp")],
            Manager::Bun,
        ),
        (
            "bun@1.2.0",
            vec![
                ("yarn.lock", BERRY),
                (".yarnrc.yml", "plugins:\n  - path: ./plugin.cjs"),
            ],
            Manager::Bun,
        ),
        (
            "npm@11.0.0",
            vec![("yarn.lock", BERRY), ("package-lock.json", "{}")],
            Manager::Npm,
        ),
    ] {
        let manifest = format!(r#"{{"packageManager":"{pin}"}}"#);
        let mut files = vec![("package.json", manifest.as_str()), ("bun.lock", LOCK)];
        files.extend(others.iter().copied());
        let selected = roots(&inputs(&files), &[]);
        assert!(
            matches!(&selected, Ok(selected) if selected[0].manager == manager),
            "{pin} {others:?}: {selected:?}"
        );
    }
    let base = inputs(&[
        ("package.json", r#"{"packageManager":"bun@1.3.0"}"#),
        ("package-lock.json", "{}"),
    ]);
    assert!(matches!(roots(&base, &[]), Err(Error::UnsupportedManager)));
}

#[test]
fn any_bun_from_1_2_0_in_semantic_version_order_installs() {
    let base = inputs(&[("package.json", "{}"), ("bun.lock", LOCK)]);
    let mut root = roots(&base, &[]).unwrap().remove(0);
    for version in [
        "1.2.0",
        "1.4.4",
        "2.0.0",
        "1.3.0-canary.5",
        "1.2.1-debug",
        "1.2.0+e2c6c4a",
        "1.3.0-canary.5+e2c6c4a",
    ] {
        root.validate_version(version.as_bytes()).unwrap();
        assert_eq!(root.version, version);
    }
    for version in [
        "1.1.43",
        "0.9.9",
        "bun",
        "1.2.0-canary.5",
        "1.2.0-canary.5+e2c6c4a",
        "1.1.43+e2c6c4a",
        "1.3",
        "1.3.0-",
        "1.3.0+",
        "1.3.0-canary..5",
        "1.3.0-canary_5",
    ] {
        assert!(
            matches!(
                root.validate_version(version.as_bytes()),
                Err(Error::UnsupportedVersion)
            ),
            "{version}"
        );
    }
}

#[test]
fn pnpm_and_yarn_pins_still_refuse_a_prerelease() {
    for (manifest, lock) in [
        (
            r#"{"packageManager":"pnpm@11.0.0-rc.1"}"#,
            ("pnpm-lock.yaml", "lockfileVersion: '9.0'"),
        ),
        (
            r#"{"packageManager":"yarn@1.22.23-rc.1"}"#,
            ("yarn.lock", "# yarn lockfile v1"),
        ),
    ] {
        let base = inputs(&[("package.json", manifest), lock]);
        assert!(
            matches!(roots(&base, &[]), Err(Error::UnsupportedVersion)),
            "{manifest}"
        );
    }
}

#[test]
fn a_binary_bun_lockfile_alone_keeps_the_fallback() {
    for manifest in ["{}", r#"{"packageManager":"bun@1.2.0"}"#] {
        let base = inputs(&[("package.json", manifest), ("bun.lockb", "binary")]);
        assert!(
            matches!(roots(&base, &[]), Err(Error::UnsupportedManager)),
            "{manifest}"
        );
    }
}

#[test]
fn a_bun_security_scanner_beside_the_root_keeps_the_fallback() {
    for config in [
        "[install.security]\nscanner = \"@acme/scanner\"",
        "install.security.scanner = \"@acme/scanner\"",
        "[install]\nsecurity = { scanner = \"@acme/scanner\" }",
        "[install\n",
    ] {
        let base = inputs(&[
            ("app/package.json", "{}"),
            ("app/bun.lock", LOCK),
            ("app/bunfig.toml", config),
        ]);
        let result = roots(&base, &["app".into()]);
        assert!(
            matches!(&result, Err(Error::InvalidInput { path }) if path == "app/bunfig.toml"),
            "{config}"
        );
    }
    for (lock, config, manager) in [
        (
            ("app/bun.lock", LOCK),
            "[install]\nregistry = \"https://registry.npmjs.org\"",
            Manager::Bun,
        ),
        (("app/bun.lock", LOCK), "[install.security]\n", Manager::Bun),
        (
            ("app/package-lock.json", "{}"),
            "[install.security]\nscanner = \"@acme/scanner\"",
            Manager::Npm,
        ),
    ] {
        let base = inputs(&[
            ("app/package.json", "{}"),
            lock,
            ("app/bunfig.toml", config),
        ]);
        let selected = roots(&base, &["app".into()]).unwrap();
        assert_eq!(selected[0].manager, manager, "{config}");
    }
}
