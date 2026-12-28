//! Accepted values of the upload metadata fields, and the error of each rejected one.

use std::path::Path;

use crate::output::upload_fields::{BaseRef, Branch, ConfigPath, FieldError, PathFault, TextFault};

#[test]
fn branch_and_base_ref_keep_each_name_of_up_to_255_bytes() {
    for name in [
        "HEAD".to_owned(),
        "feature/with space".to_owned(),
        "機能/👩\u{200d}💻".to_owned(),
        "x".repeat(255),
        "é".repeat(127),
    ] {
        assert_eq!(Branch::new(&name).unwrap().as_str(), name);
        assert_eq!(BaseRef::new(&name).unwrap().as_str(), name);
    }
}

#[test]
fn branch_and_base_ref_errors_name_the_field_the_reason_and_the_value() {
    let long = "é".repeat(128);
    for (name, fault, problem) in [
        ("", TextFault::Empty, " is empty.".to_owned()),
        (
            long.as_str(),
            TextFault::TooLong,
            format!(" has more than 255 bytes: {long}."),
        ),
        (
            "bad\u{85}name",
            TextFault::Control,
            " has a control character: bad\u{85}name.".to_owned(),
        ),
    ] {
        let branch = Branch::new(name).unwrap_err();
        assert_eq!(
            branch,
            FieldError::Branch {
                name: name.to_owned(),
                fault
            }
        );
        assert_eq!(
            branch.problem().joined(),
            format!("The branch name{problem}")
        );
        let base = BaseRef::new(name).unwrap_err();
        assert_eq!(
            base,
            FieldError::BaseRef {
                name: name.to_owned(),
                fault
            }
        );
        assert_eq!(base.problem().joined(), format!("The base ref{problem}"));
    }
}

#[test]
fn a_branch_from_git_keeps_a_text_name_and_names_one_that_is_not_utf8() {
    for name in ["HEAD", "機能/é", "bad\u{fffd}-name"] {
        let branch = Branch::from_git(name.as_bytes()).unwrap();
        assert_eq!(branch.as_str(), name);
    }
    let error = Branch::from_git(b"bad-\xff-name").unwrap_err();
    assert_eq!(
        error,
        FieldError::Branch {
            name: "bad-\u{fffd}-name".to_owned(),
            fault: TextFault::NotUtf8
        }
    );
    assert_eq!(
        error.to_string(),
        "[mokly-model/upload-field] The branch name is not UTF-8: bad-\u{fffd}-name. Rename the branch, then publish again."
    );
}

#[test]
fn config_path_keeps_each_portable_path_below_the_git_root() {
    for path in [
        "mokly.config.json".to_owned(),
        "my tools/..é/a\u{200d}b.json".to_owned(),
        "c".repeat(1024),
    ] {
        let file = Path::new("/repo").join(&path);
        let accepted = ConfigPath::new(&file, Path::new("/repo")).unwrap();
        assert_eq!(accepted.as_str(), path);
    }
}

#[test]
fn config_path_errors_name_the_path_and_the_reason() {
    let long = "c".repeat(1025);
    for (file, path, fault, reason) in [
        (
            "/other/mokly.config.json",
            "/other/mokly.config.json",
            PathFault::Outside,
            "file is outside the Git repository",
        ),
        (
            "/repo-two/mokly.config.json",
            "/repo-two/mokly.config.json",
            PathFault::Outside,
            "file is outside the Git repository",
        ),
        (
            &format!("/repo/{long}"),
            &long,
            PathFault::TooLong,
            "path has more than 1024 bytes",
        ),
        (
            "/repo/a\tb.json",
            "a\tb.json",
            PathFault::Control,
            "path has a control character",
        ),
        (
            "/repo/my:config.json",
            "my:config.json",
            PathFault::Colon,
            "path has a colon",
        ),
        (
            "/repo/../config.json",
            "../config.json",
            PathFault::Segment,
            "path has an empty, . or .. part",
        ),
    ] {
        let error = ConfigPath::new(Path::new(file), Path::new("/repo")).unwrap_err();
        assert_eq!(
            error,
            FieldError::ConfigPath {
                path: path.to_owned(),
                fault
            }
        );
        assert_eq!(
            error.problem().joined(),
            format!("The configuration {reason}: {path}.")
        );
    }
}

#[cfg(unix)]
#[test]
fn config_path_rejects_a_backslash_that_is_part_of_a_name() {
    assert_eq!(
        ConfigPath::new(Path::new("/repo/back\\slash.json"), Path::new("/repo")),
        Err(FieldError::ConfigPath {
            path: "back\\slash.json".to_owned(),
            fault: PathFault::Backslash
        })
    );
}

#[cfg(windows)]
#[test]
fn config_path_turns_windows_separators_into_slashes() {
    let accepted = ConfigPath::new(
        Path::new(r"C:\repo\tools\mokly.config.json"),
        Path::new("C:/repo"),
    )
    .unwrap();
    assert_eq!(accepted.as_str(), "tools/mokly.config.json");
}
