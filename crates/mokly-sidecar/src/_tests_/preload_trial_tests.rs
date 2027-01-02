//! The lines of a trial between other text.

use std::fs;

use serde_json::json;

use super::loads;

#[test]
fn a_trial_tells_the_files_of_its_own_lines_only() {
    let folder = tempfile::tempdir().unwrap();
    let file = dunce::canonicalize(folder.path()).unwrap().join("a b.mjs");
    fs::write(&file, "").unwrap();
    let line = |value: &serde_json::Value| format!("\n\u{1e}{value}\n");
    let output = [
        "text of the project".to_owned(),
        line(&json!(file)),
        line(&json!(folder.path())),
        line(&json!(folder.path().join("gone.mjs"))),
        "more text\nmokly: end\n".to_owned(),
    ]
    .concat();
    assert_eq!(loads(&output), Some([file].into()));
    assert_eq!(loads(&(line(&json!(null)) + &output)), None);
}
