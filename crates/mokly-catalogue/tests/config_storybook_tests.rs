//! Storybook folder configuration through the working source tree.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Code;
use mokly_catalogue::error::{CatalogueError, Result};
use mokly_catalogue::working_tree::WorkingTree;
use tempfile::TempDir;

fn load(root: &Path, config: &str) -> Result<ResolvedConfig> {
    let directory = root.join("tools");
    fs::create_dir_all(directory.join("specs")).unwrap();
    fs::write(directory.join("mokly.config.json"), config).unwrap();
    Loader {
        tree: Arc::new(WorkingTree),
    }
    .load(&directory, Some(Path::new("mokly.config.json")))
}

fn storybook_folders(config: &ResolvedConfig) -> Vec<String> {
    let parts = config.input.parts.as_ref().map_or(1, Vec::len);
    (0..parts)
        .map(|part| config.storybook_folder(part))
        .collect()
}

#[test]
fn both_storybook_field_forms_resolve_against_the_base_folder_of_the_part() {
    let root = TempDir::new().unwrap();
    fs::create_dir_all(root.path().join("packages/ui/.storybook")).unwrap();
    fs::create_dir_all(root.path().join("other")).unwrap();
    let config = load(
        root.path(),
        r#"{"repoRoot":"..","parts":[
        {"roots":[{"dir":"specs"}],"storybook":"../packages/./ui/.storybook"},
        {"dir":"../packages/ui","roots":[{"dir":"."}],"storybook":{"config":"../../other"}}
    ]}"#,
    )
    .unwrap();
    assert_eq!(
        storybook_folders(&config),
        ["packages/ui/.storybook", "other"]
    );
}

#[test]
fn a_part_without_the_field_uses_the_storybook_folder_of_its_base_folder() {
    let root = TempDir::new().unwrap();
    fs::create_dir_all(root.path().join(".storybook")).unwrap();
    fs::create_dir_all(root.path().join("packages/ui/.storybook")).unwrap();
    let parts = load(
        root.path(),
        r#"{"repoRoot":"..","parts":[{},{"dir":"../packages/ui","roots":[{"dir":"."}]}]}"#,
    )
    .unwrap();
    assert_eq!(
        storybook_folders(&parts),
        ["tools/.storybook", "packages/ui/.storybook"]
    );
    let flat = load(
        root.path(),
        r#"{"repoRoot":"..","roots":[{"dir":"specs"}]}"#,
    )
    .unwrap();
    assert_eq!(storybook_folders(&flat), ["tools/.storybook"]);
}

#[test]
fn missing_and_non_directory_storybook_paths_name_the_field() {
    let root = TempDir::new().unwrap();
    fs::write(root.path().join("storybook.json"), "{}").unwrap();
    fs::create_dir_all(root.path().join("tools/stories")).unwrap();
    for folder in ["../missing", "../storybook.json"] {
        let storybook = format!(r#"{{"config":"{folder}"}}"#);
        for (fields, setting) in [
            (
                format!(r#""roots":[{{"dir":"specs"}}],"storybook":{storybook}"#),
                "storybook",
            ),
            (
                format!(
                    r#""parts":[{{}},{{"roots":[{{"dir":"stories"}}],"storybook":{storybook}}}]"#
                ),
                "parts[1].storybook",
            ),
        ] {
            let config = format!(r#"{{"repoRoot":"..",{fields}}}"#);
            let CatalogueError::Config(issue) = load(root.path(), &config).unwrap_err() else {
                panic!()
            };
            assert_eq!(issue.code, Code::ConfigInvalid);
            assert_eq!(
                issue.message.joined(),
                format!("{setting}: not an existing directory: {folder}")
            );
        }
    }
}

#[cfg(unix)]
#[test]
fn directory_settings_cannot_escape_lexically_or_through_a_link() {
    let root = TempDir::new().unwrap();
    let outside = TempDir::new().unwrap();
    std::os::unix::fs::symlink(outside.path(), root.path().join("linked")).unwrap();
    for folder in ["../linked", "../.."] {
        for (fields, setting) in [
            (
                format!(r#""roots":[{{"dir":"specs"}}],"storybook":"{folder}""#),
                "storybook",
            ),
            (format!(r#""roots":[{{"dir":"{folder}"}}]"#), "roots[0].dir"),
            (
                format!(r#""parts":[{{}},{{"dir":"{folder}"}}]"#),
                "parts[1].dir",
            ),
        ] {
            let config = format!(r#"{{"repoRoot":"..",{fields}}}"#);
            let CatalogueError::Config(issue) = load(root.path(), &config).unwrap_err() else {
                panic!()
            };
            assert_eq!(issue.code, Code::ConfigInvalid);
            assert_eq!(
                issue.message.joined(),
                format!("{setting}: {folder} is outside repoRoot"),
                "{config}"
            );
        }
    }
}
