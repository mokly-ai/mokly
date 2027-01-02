//! The names that need no Node process to know that they give no file of the repository, and the key
//! of the files that the other names give.

use std::fs;
use std::path::Path;

use crate::base_preloads::{PreloadAnswer, PreloadAnswers};
use crate::node_options::NodeOptions;

use super::{Preloads, installed};

#[test]
fn only_a_name_that_can_give_a_repository_file_needs_a_lookup() {
    let folder = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(folder.path()).unwrap();
    let repository = root.join("repository");
    for path in [
        "repository/node_modules/tool",
        "repository/node_modules/@scope/tool",
        "repository/node_modules/itself",
        "repository/packages/own",
        "node_modules/above",
    ] {
        fs::create_dir_all(root.join(path)).unwrap();
    }
    for file in ["hooks.mjs", "node_modules/tool/index.js"] {
        fs::write(repository.join(file), "").unwrap();
    }
    fs::write(root.join("outside.cjs"), "").unwrap();
    fs::write(repository.join("package.json"), r#"{"name":"itself"}"#).unwrap();
    fs::write(repository.join(".pnp.cjs"), "").unwrap();
    let absolute = |path: &str| root.join(path).to_str().unwrap().to_owned();
    let address = |path: &str| {
        let start = if cfg!(windows) { "file:///" } else { "file://" };
        format!("{start}{}", absolute(path))
    };
    for (name, expected) in [
        ("tool".to_owned(), true),
        ("tool/register".to_owned(), true),
        ("@scope/tool/register".to_owned(), true),
        ("above".to_owned(), true),
        (absolute("outside.cjs"), true),
        (absolute("repository/node_modules/tool/index.js"), true),
        ("unknown".to_owned(), false),
        ("itself/hooks".to_owned(), false),
        ("./hooks.mjs".to_owned(), false),
        ("./hooks".to_owned(), false),
        ("../outside.cjs".to_owned(), true),
        ("./node_modules/tool/index.js".to_owned(), true),
        ("./node_modules/tool/index".to_owned(), true),
        ("./gone".to_owned(), false),
        (absolute("repository/.pnp.cjs"), true),
        (absolute("repository/hooks.mjs"), false),
        (address("repository/hooks.mjs"), false),
        (address("repository/node_modules/tool/index.js"), true),
        (address("repository/node_modules/tool/index.js?a"), false),
    ] {
        assert_eq!(installed(&repository, &name), expected, "{name}");
    }
}

#[cfg(unix)]
#[test]
fn a_linked_workspace_package_needs_a_lookup() {
    let folder = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(folder.path()).unwrap();
    fs::create_dir_all(root.join("packages/own")).unwrap();
    fs::create_dir_all(root.join("node_modules")).unwrap();
    std::os::unix::fs::symlink(root.join("packages/own"), root.join("node_modules/own")).unwrap();
    assert!(!installed(&root, "own"));
}

/// The modules of `options` in a folder where each `./` name gives the file with this name.
fn preloads(root: &Path, options: &str) -> Preloads {
    let options = NodeOptions::parse(options.to_owned()).unwrap();
    let modules = (options.preloads.iter())
        .map(|preload| {
            let name = preload.name.strip_prefix("./");
            PreloadAnswer {
                address: None,
                absent: false,
                file: name.map(|name| root.join(name.split(['?', '#']).next().unwrap())),
            }
        })
        .collect();
    let answers = PreloadAnswers {
        modules,
        loader: String::new(),
    };
    Preloads::new(root.into(), options, Some(answers), root.into())
}

#[test]
fn the_key_holds_the_order_the_lookup_the_path_and_the_bytes_of_each_file() {
    let (folder, other) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    for root in [folder.path(), other.path()] {
        for (name, text) in [("a.mjs", "a"), ("b.mjs", "b"), ("copy.mjs", "a")] {
            fs::write(root.join(name), text).unwrap();
        }
    }
    let key = |options: &str| preloads(folder.path(), options).current_key();
    let first = key("--import=./a.mjs --import=./b.mjs");
    assert!(first.is_some());
    for changed in [
        "--import=./b.mjs --import=./a.mjs",
        "--import=./a.mjs -r ./b.mjs",
        "--import=./copy.mjs --import=./b.mjs",
        "--import=./a.mjs?again --import=./b.mjs",
        "--import=./a.mjs#again --import=./b.mjs",
        "--import=./a.mjs --loader=./b.mjs",
        "--import=./a.mjs",
    ] {
        assert_ne!(first, key(changed), "{changed}");
    }
    assert_eq!(key("--import=tool"), None);

    let same = preloads(other.path(), "--import=./a.mjs --import=tool -r ./b.mjs");
    assert_eq!(same.current_key(), key("--import=./a.mjs -r ./b.mjs"));
}

#[test]
fn a_file_that_changes_during_a_run_gives_a_key_of_this_run_only() {
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("a.mjs");
    fs::write(&file, "before").unwrap();
    let run = || preloads(folder.path(), "--import=./a.mjs");
    let key = |preloads: &Preloads| {
        preloads.check();
        preloads.current_key()
    };
    let (first, second) = (run(), run());
    let before = key(&first);
    assert_eq!(before, key(&second));

    fs::write(&file, "after").unwrap();
    let after = key(&first);
    assert_eq!(after, key(&first));
    for other in [before, key(&second), key(&run())] {
        assert_ne!(after, other);
    }

    fs::write(&file, "before").unwrap();
    assert_eq!(key(&first), after, "a process can still hold the edit");
}

#[test]
fn a_failed_lookup_gives_a_key_of_this_run_only() {
    let folder = tempfile::tempdir().unwrap();
    let run = || {
        let options = NodeOptions::parse("--import=./a.mjs".to_owned()).unwrap();
        Preloads::new(folder.path().into(), options, None, folder.path().into()).current_key()
    };
    assert!(run().is_some());
    assert_ne!(run(), run());
}

#[test]
fn an_absolute_name_gives_both_sides_one_key() {
    let (folder, base) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    fs::write(folder.path().join("a.mjs"), "a").unwrap();
    let head = preloads(folder.path(), "--import=./a.mjs");
    let side = Preloads::new(
        head.installation.clone(),
        NodeOptions::parse("--import=./a.mjs".to_owned()).unwrap(),
        Some(head.answers.clone()),
        base.path().into(),
    );
    assert_eq!(head.current_key(), side.current_key());
}
