//! The key of the files that the modules of `NODE_OPTIONS` load.

use std::fs;
use std::path::Path;

use crate::base_preloads::{PreloadAnswer, PreloadAnswers};
use crate::node_options::NodeOptions;
use crate::preload_key::PreloadState;

use super::{Files, Preloads};

/// The modules of `options` in a folder where each `./` name gives the file with this name.
fn preloads(root: &Path, options: &str) -> Preloads {
    let options = NodeOptions::parse(options.to_owned()).unwrap();
    let modules = (options.preloads.iter())
        .map(|preload| {
            let name = preload.name.strip_prefix("./");
            PreloadAnswer {
                address: None,
                absent: false,
                tool: None,
                file: name.map(|name| root.join(name.split(['?', '#']).next().unwrap())),
            }
        })
        .collect();
    let answers = PreloadAnswers {
        modules,
        ..Default::default()
    };
    Preloads::new(root.into(), root, options, answers, Files::default())
}

#[test]
fn the_key_holds_the_order_the_lookup_the_path_and_the_bytes_of_each_file() {
    let (folder, other) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    for root in [folder.path(), other.path()] {
        for (name, text) in [("a.mjs", "a"), ("b.mjs", "b"), ("copy.mjs", "a")] {
            fs::write(root.join(name), text).unwrap();
        }
    }
    let key = |options: &str| preloads(folder.path(), options).digest();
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
    assert_ne!(key("--import=tool/a"), key("--import=tool/b"));
    assert_eq!(key("--import=/outside/tool.js"), None);

    let options = "--import=./a.mjs --import=tool -r ./b.mjs";
    assert_eq!(preloads(other.path(), options).digest(), key(options));
}

#[test]
fn a_file_that_changes_during_a_run_gives_a_key_of_this_run_only() {
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("a.mjs");
    fs::write(&file, "before").unwrap();
    let run = || preloads(folder.path(), "--import=./a.mjs");
    let key = |preloads: &Preloads| {
        preloads.check();
        preloads.digest()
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
fn an_absolute_name_gives_both_sides_one_key() {
    let (folder, base) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    fs::write(folder.path().join("a.mjs"), "a").unwrap();
    let head = preloads(folder.path(), "--import=./a.mjs");
    let side = Preloads::new(
        head.installation.clone(),
        base.path(),
        NodeOptions::parse("--import=./a.mjs".to_owned()).unwrap(),
        head.answers.clone(),
        Files::default(),
    );
    assert_eq!(head.digest(), side.digest());
}

#[test]
fn the_key_holds_the_bytes_of_each_loaded_file_and_the_versions_of_the_packages() {
    let (folder, base) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let package = |version: &str| {
        let text = format!(r#"{{"name":"tool","version":"{version}"}}"#);
        fs::write(folder.path().join("tool.json"), text).unwrap();
    };
    for (root, value) in [(folder.path(), "one"), (base.path(), "one")] {
        fs::write(root.join("a.mjs"), "").unwrap();
        fs::write(root.join("value.json"), value).unwrap();
    }
    let side = |root: &Path| {
        let options = NodeOptions::parse("--import=./a.mjs".to_owned()).unwrap();
        let answers = PreloadAnswers::default();
        let files = Files {
            repository: [root.join("value.json")].into(),
            manifests: [folder.path().join("tool.json")].into(),
        };
        Preloads::new(folder.path().into(), root, options, answers, files)
    };
    package("1.0.0");
    let first = side(folder.path());
    assert_eq!(first.digest(), side(base.path()).digest());

    fs::write(base.path().join("value.json"), "two").unwrap();
    assert_ne!(first.digest(), side(base.path()).digest());

    package("2.0.0");
    assert_ne!(first.digest(), side(folder.path()).digest());
    first.check();
    assert_ne!(first.digest(), side(folder.path()).digest());
}
