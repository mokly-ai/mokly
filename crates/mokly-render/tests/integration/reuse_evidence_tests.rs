//! Physical-only metadata must invalidate the core's bundle shortcut.

use std::fs;
#[cfg(unix)]
use std::os::unix::fs::MetadataExt;
#[cfg(unix)]
use std::path::Path;

use mokly_model::material::digest;
use mokly_render::physical_inputs::{PhysicalInputs, SystemPhysicalInputs};
use mokly_sidecar::compiled::{PhysicalEntry, PhysicalEntryKind, PhysicalInput};
use mokly_sidecar::methods::Call;

use super::support::{Consumer, link_directory, unlink_directory, workspace};

#[test]
fn canonical_file_records_reject_an_introduced_source_directory_link() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    let text = "export {value} from '../value.ts';";
    fs::create_dir(root.join("chosen")).unwrap();
    fs::create_dir_all(root.join("changed/nested")).unwrap();
    fs::write(root.join("chosen/source.ts"), text).unwrap();
    fs::write(root.join("changed/nested/source.ts"), text).unwrap();
    fs::write(root.join("value.ts"), "export const value='old';").unwrap();
    fs::write(root.join("changed/value.ts"), "export const value='new';").unwrap();
    let file = root.join("chosen/source.ts");
    let records = [
        (file.clone(), PhysicalInput::FilePath),
        (
            file.clone(),
            PhysicalInput::File {
                digest: digest(text.as_bytes()),
            },
        ),
        (
            root.join("chosen"),
            PhysicalInput::Directory {
                entries: vec![PhysicalEntry {
                    name: "source.ts".into(),
                    kind: PhysicalEntryKind::File,
                    target: None,
                }],
            },
        ),
    ];
    let matches = || {
        records
            .each_ref()
            .map(|(path, record)| SystemPhysicalInputs.matches(path, record).unwrap())
    };
    assert_eq!(matches(), [true, true, true]);
    fs::rename(root.join("chosen"), root.join("retained")).unwrap();
    link_directory(&root.join("changed/nested"), &root.join("chosen"));
    assert_eq!(matches(), [false, false, false]);
}

#[test]
fn a_no_file_record_matches_until_a_file_appears() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    let candidate = root.join("folder/value");
    let missing = |record| SystemPhysicalInputs.matches(&candidate, &record).unwrap();
    assert!(missing(PhysicalInput::NoFile));
    fs::write(root.join("folder"), "").unwrap();
    assert!(missing(PhysicalInput::NoFile));
    fs::remove_file(root.join("folder")).unwrap();
    fs::create_dir_all(candidate.join("nested")).unwrap();
    assert!(missing(PhysicalInput::NoFile));
    assert!(!missing(PhysicalInput::Absent));
    fs::remove_dir_all(&candidate).unwrap();
    link_directory(&root.join("first"), &candidate);
    assert!(missing(PhysicalInput::NoFile));
    unlink_directory(&candidate);
    fs::write(&candidate, "").unwrap();
    assert!(!missing(PhysicalInput::NoFile));
}

#[cfg(unix)]
#[test]
fn a_state_record_matches_until_the_path_reaches_another_file() {
    let directory = tempfile::tempdir().unwrap();
    let file = directory.path().join("theme.ts");
    let matches = |path: &Path, state: &str| {
        let state = PhysicalInput::State {
            state: state.into(),
        };
        SystemPhysicalInputs.matches(path, &state).unwrap()
    };
    fs::write(&file, "one").unwrap();
    let entry = fs::metadata(&file).unwrap();
    let modified = i128::from(entry.mtime()) * 1_000_000_000 + i128::from(entry.mtime_nsec());
    let state = format!("{}:{}:{}:{modified}", entry.dev(), entry.ino(), entry.len());
    let link = directory.path().join("link.ts");
    std::os::unix::fs::symlink(&file, &link).unwrap();
    assert!(matches(&file, &state));
    assert!(matches(&link, &state));
    fs::write(&file, "other").unwrap();
    assert!(!matches(&file, &state));
    fs::remove_file(&file).unwrap();
    assert!(!matches(&file, &state));
}

#[test]
fn a_skipped_link_record_matches_until_the_link_reaches_a_file() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    let candidate = root.join("value.ts");
    let record = PhysicalInput::Link {
        target: candidate.to_str().unwrap().into(),
    };
    let skipped = || SystemPhysicalInputs.matches(&candidate, &record).unwrap();
    link_directory(&root.join("first"), &candidate);
    assert!(skipped());
    fs::create_dir(root.join("first")).unwrap();
    assert!(skipped());
    unlink_directory(&candidate);
    link_directory(&root.join("second"), &candidate);
    assert!(skipped());
    unlink_directory(&candidate);
    fs::write(&candidate, "export {};").unwrap();
    assert!(!skipped());
    fs::remove_file(&candidate).unwrap();
    let file = root.join("file.ts");
    fs::write(&file, "export {};").unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(&file, &candidate).unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_file(&file, &candidate).unwrap();
    assert!(!skipped());
}

#[cfg(unix)]
#[test]
fn a_directory_record_rejects_a_linked_folder_that_becomes_a_file() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    let target = root.join("target.ts");
    fs::create_dir_all(root.join("listed")).unwrap();
    fs::create_dir(&target).unwrap();
    link_directory(&target, &root.join("listed/value.ts"));
    let record = PhysicalInput::Directory {
        entries: vec![PhysicalEntry {
            name: "value.ts".into(),
            kind: PhysicalEntryKind::DirectoryLink,
            target: Some(target.to_str().unwrap().into()),
        }],
    };
    let matches = || {
        SystemPhysicalInputs
            .matches(&root.join("listed"), &record)
            .unwrap()
    };
    assert!(matches());
    fs::remove_dir(&target).unwrap();
    fs::write(&target, "export {};").unwrap();
    assert!(!matches());
}

#[test]
fn a_jsconfig_edit_reaches_the_sidecar_instead_of_the_bundle_fast_path() {
    let fixture = Consumer::single();
    fixture.write("jsconfig.json", r#"{"compilerOptions":{}}"#);
    let original = fixture.generation(fixture.prepare().unwrap());
    let bundle_calls = || {
        fixture
            .pool
            .calls
            .lock()
            .unwrap()
            .iter()
            .filter(|call| matches!(call, Call::Bundle(_)))
            .count()
    };
    let before = bundle_calls();
    assert!(before > 0);
    fixture.prepare().unwrap();
    assert_eq!(bundle_calls(), before);
    fixture.write(
        "jsconfig.json",
        r#"{"compilerOptions":{"alwaysStrict":true}}"#,
    );
    let changed = fixture.prepare().unwrap();
    assert!(
        bundle_calls() > before,
        "physical metadata must reach the bundle input check"
    );
    assert_ne!(
        changed.javascript.generation.as_ref().unwrap().id,
        original
            .catalogue()
            .javascript
            .generation
            .as_ref()
            .unwrap()
            .id
    );
}

#[test]
fn incomplete_compilations_get_fresh_ids_and_descriptions() {
    let fixture = Consumer::single();
    fixture.write("extra-config.json", r#"{"compilerOptions":{}}"#);
    let extension = fixture.root().join("extra-config.json");
    fixture.write(
        "tsconfig.json",
        &serde_json::json!({ "extends": [extension, 1] }).to_string(),
    );
    let original = fixture.generation(fixture.prepare().unwrap());
    let describe_calls = || {
        fixture
            .pool
            .calls
            .lock()
            .unwrap()
            .iter()
            .filter(|call| matches!(call, Call::Describe(_)))
            .count()
    };
    let before = describe_calls();
    assert!(before > 0);
    fixture.write(
        "extra-config.json",
        r#"{"compilerOptions":{"alwaysStrict":true}}"#,
    );
    let changed = fixture.prepare().unwrap();
    assert!(
        describe_calls() > before,
        "incomplete compilation must describe again"
    );
    assert_ne!(
        changed.javascript.generation.as_ref().unwrap().id,
        original
            .catalogue()
            .javascript
            .generation
            .as_ref()
            .unwrap()
            .id
    );
}

#[test]
fn a_peer_manifest_edit_gets_a_new_generation_and_description() {
    let fixture = Consumer::single();
    fixture.without_installation();
    fixture.write("installation/package.json", "{}");
    link_directory(
        &workspace().join("node_modules"),
        &fixture.root().join("installation/node_modules"),
    );
    fixture.replace(
        "mokly.config.json",
        r#""postcss": "postcss.mjs""#,
        r#""postcss": "postcss.mjs", "moduleResolution": {"packageRoots":["installation"]}"#,
    );
    fixture.write(
        "node_modules/@emotion/server/create-instance/index.js",
        "module.exports={};",
    );
    fixture.write(
        "node_modules/@emotion/server/create-instance/package.json",
        r#"{"main":"index.js"}"#,
    );
    fixture.write(
        "node_modules/@emotion/server/package.json",
        r#"{"name":"@emotion/server","version":"1"}"#,
    );
    let original = fixture.generation(fixture.prepare().unwrap());
    let describe_calls = || {
        fixture
            .pool
            .calls
            .lock()
            .unwrap()
            .iter()
            .filter(|call| matches!(call, Call::Describe(_)))
            .count()
    };
    let before = describe_calls();
    assert!(before > 0);
    fixture.prepare().unwrap();
    assert_eq!(describe_calls(), before);
    fixture.write(
        "node_modules/@emotion/server/package.json",
        r#"{"name":"@emotion/server","version":"2"}"#,
    );
    let changed = fixture.prepare().unwrap();
    assert!(
        describe_calls() > before,
        "a changed peer must describe again"
    );
    assert_ne!(
        changed.javascript.generation.as_ref().unwrap().id,
        original
            .catalogue()
            .javascript
            .generation
            .as_ref()
            .unwrap()
            .id
    );
}
