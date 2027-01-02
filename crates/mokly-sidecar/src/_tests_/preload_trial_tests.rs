//! The lines of a trial between other text.

use std::fs;

use mokly_model::material::digest;
use serde_json::json;

use super::loads;

#[test]
fn a_trial_tells_the_files_of_its_own_lines_only() {
    let folder = tempfile::tempdir().unwrap();
    let file = dunce::canonicalize(folder.path()).unwrap().join("a b.mjs");
    fs::write(&file, "seen").unwrap();
    let line = |value: &serde_json::Value| format!("\n\u{1e}{value}\n");
    let output = [
        "text of the project".to_owned(),
        line(&json!([file, digest(b"seen")])),
        line(&json!([folder.path(), ""])),
        line(&json!([folder.path().join("gone.mjs"), ""])),
        "more text\nmokly: end\n".to_owned(),
    ]
    .concat();
    assert_eq!(loads(&output), Some([file.clone()].into()));
    assert_eq!(loads(&(line(&json!(null)) + &output)), None);
    fs::write(&file, "edited").unwrap();
    assert_eq!(loads(&output), None, "a module saw other bytes");
}

#[cfg(unix)]
#[test]
fn a_trial_tells_a_link_and_its_target() {
    let folder = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(folder.path()).unwrap();
    let (link, target) = (root.join("link.txt"), root.join("target.txt"));
    fs::write(&target, "").unwrap();
    std::os::unix::fs::symlink(&target, &link).unwrap();
    let line = format!("\u{1e}{}\n", json!([link, null]));
    assert_eq!(loads(&line), Some([link, target].into()));
}
