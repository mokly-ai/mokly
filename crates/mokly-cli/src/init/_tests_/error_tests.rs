//! Every setup failure path uses one invocation-relative output form.

use std::path::Path;

use super::{InitError, ManifestError, PathProblem};

#[test]
fn init_failure_paths_follow_the_invocation_in_every_error_kind() {
    for (error, expected) in [
        (
            InitError::PackageMissing {
                path: "/repo/app/package.json".into(),
            },
            "[mokly/init-package-missing] package.json: no package.json was found",
        ),
        (
            InitError::PackageInvalid {
                path: "/repo/package.json".into(),
                source: ManifestError::Object("scripts"),
            },
            "[mokly/init-package-invalid] ../package.json: scripts must be a JSON object",
        ),
        (
            InitError::path(
                Path::new("/repo/.claude/skills/mokly/SKILL.md"),
                PathProblem::Overlap("/repo/mokly.config.json".into()),
            ),
            "[mokly/init-path-conflict] ../.claude/skills/mokly/SKILL.md: the path overlaps another setup file: ../mokly.config.json",
        ),
    ] {
        assert_eq!(
            error.for_output(Path::new("/repo/app")).to_string(),
            expected
        );
    }
}

#[test]
fn init_failure_paths_keep_absolute_posix_spelling_without_a_relative_path() {
    #[cfg(windows)]
    let (cwd, path, expected) = (
        Path::new("C:\\repo"),
        Path::new("D:\\installed\\skills/mokly/SKILL.md"),
        "[mokly/init-path-conflict] D:/installed/skills/mokly/SKILL.md: the path cannot be expressed relative to the current directory or package",
    );
    #[cfg(not(windows))]
    let (cwd, path, expected) = (
        Path::new(""),
        Path::new("/installed/skills/mokly/SKILL.md"),
        "[mokly/init-path-conflict] /installed/skills/mokly/SKILL.md: the path cannot be expressed relative to the current directory or package",
    );
    let error = InitError::path(path, PathProblem::Relative);
    assert_eq!(error.for_output(cwd).to_string(), expected);
}
