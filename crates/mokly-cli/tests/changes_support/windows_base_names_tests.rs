//! A Git base can name sources Windows cannot hold as native paths.

use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

use super::changes_support::{base, git, run_configured};

#[test]
fn non_native_base_names_keep_the_head_build_and_report_each_invalid_path() {
    let fixture = base(&[(
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<p>Home</p>",
    )]);
    let root = fixture.path();
    let base_commit = historical_base(root);
    let output = run_configured(root, &["build"], None, &[], "plain");
    let stdout = String::from_utf8(output.stdout).unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();

    assert_eq!(output.status.code(), Some(0), "{stdout}\n{stderr}");
    assert!(
        stdout.contains("Changes unavailable · base validation failed"),
        "{stdout}\n{stderr}"
    );
    let expected = [
        r"specs/a\b/home.screen.html",
        "specs/c:2026.screen.html",
        r"specs/report\2026.screen.html",
    ]
    .map(|path| {
        format!(
            "base {base_commit}: [mokly/build-invalid] [mokly/invalid-source-path] \
             {path}: the path has a backslash or a colon; rename the file or its directory"
        )
    });
    assert_eq!(
        stderr
            .lines()
            .filter(|line| line.starts_with("base "))
            .collect::<Vec<_>>(),
        expected,
        "{stderr}"
    );
}

fn historical_base(root: &Path) -> String {
    let parent = git_text(root, &["rev-parse", "HEAD"], "");
    let clean_tree = git_text(root, &["rev-parse", "HEAD^{tree}"], "");
    let home = git_text(root, &["rev-parse", "HEAD:specs/home.screen.html"], "");
    let ignore = git_text(root, &["rev-parse", "HEAD:.gitignore"], "");
    let config = git_text(root, &["rev-parse", "HEAD:mokly.config.json"], "");
    let historic = git_text(
        root,
        &["hash-object", "-w", "--stdin"],
        "---\ntitle: Historic\n---\n<p>Historic</p>",
    );
    let nested = git_text(
        root,
        &["mktree", "-z"],
        &format!("100644 blob {historic}\thome.screen.html\0"),
    );
    let specs = git_text(
        root,
        &["mktree", "-z"],
        &format!(
            "040000 tree {nested}\ta\\b\0\
             100644 blob {historic}\tc:2026.screen.html\0\
             100644 blob {home}\thome.screen.html\0\
             100644 blob {historic}\treport\\2026.screen.html\0"
        ),
    );
    let base_tree = git_text(
        root,
        &["mktree", "-z"],
        &format!(
            "100644 blob {ignore}\t.gitignore\0\
             100644 blob {config}\tmokly.config.json\0\
             040000 tree {specs}\tspecs\0"
        ),
    );
    let base_commit = git_text(
        root,
        &[
            "commit-tree",
            &base_tree,
            "-p",
            &parent,
            "-m",
            "historical names",
        ],
        "",
    );
    let head_commit = git_text(
        root,
        &[
            "commit-tree",
            &clean_tree,
            "-p",
            &base_commit,
            "-m",
            "clean head",
        ],
        "",
    );
    git(
        root,
        &["update-ref", "refs/heads/fixture-base", &base_commit],
    );
    git(
        root,
        &["update-ref", "refs/heads/fixture-head", &head_commit],
    );
    git(root, &["symbolic-ref", "HEAD", "refs/heads/fixture-head"]);
    base_commit
}

fn git_text(root: &Path, arguments: &[&str], input: &str) -> String {
    let mut child = Command::new("git")
        .current_dir(root)
        .args(arguments)
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env(
            "GIT_CONFIG_GLOBAL",
            if cfg!(windows) { "NUL" } else { "/dev/null" },
        )
        .env("GIT_AUTHOR_NAME", "Fixture")
        .env("GIT_AUTHOR_EMAIL", "fixture@example.test")
        .env("GIT_COMMITTER_NAME", "Fixture")
        .env("GIT_COMMITTER_EMAIL", "fixture@example.test")
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(input.as_bytes())
        .unwrap();
    let output = child.wait_with_output().unwrap();
    assert!(
        output.status.success(),
        "{arguments:?}: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout).unwrap().trim().to_owned()
}
