//! Install the embedded skill through the normal CLI in isolated folders.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use tempfile::TempDir;

#[cfg(unix)]
#[path = "agents_install/permissions_tests.rs"]
mod permissions_tests;

const CLAUDE: &str = ".claude/skills/mokly/SKILL.md";
const CODEX: &str = ".agents/skills/mokly/SKILL.md";
const INSTALLED_CLAUDE: &str =
    "Installed the Mokly skill for Claude Code: .claude/skills/mokly/SKILL.md\n";
const INSTALLED_CODEX: &str =
    "Installed the Mokly skill for Codex: .agents/skills/mokly/SKILL.md\n";
const FOREIGN: &[u8] = b"---\nname: custom\nmetadata:\n  name: mokly\n---\n";

#[test]
fn installs_both_skills_at_the_nearest_git_entry_without_loading_configuration() {
    let temp = tempfile::tempdir().unwrap();
    fs::create_dir(temp.path().join(".git")).unwrap();
    let checkout = temp.path().join("worktree");
    let nested = checkout.join("nested");
    fs::create_dir_all(&nested).unwrap();
    fs::write(checkout.join(".git"), "gitdir: elsewhere\n").unwrap();
    fs::write(checkout.join("mokly.config.json"), "invalid JSON").unwrap();

    let output = command(&nested)
        .env("MOKLY_SIDECARS", "invalid")
        .output()
        .unwrap();

    success(output, &format!("{INSTALLED_CLAUDE}{INSTALLED_CODEX}"));
    assert_eq!(
        installed_skill(&checkout.join(CLAUDE)),
        installed_skill(&checkout.join(CODEX))
    );
    assert!(!temp.path().join(CLAUDE).exists());
    assert!(!nested.join(CODEX).exists());
}

#[test]
fn reports_identical_bytes_as_current() {
    let temp = checkout();
    let nested = temp.path().join("nested");
    fs::create_dir(&nested).unwrap();
    let first = command(&nested)
        .args(["--agent", "codex"])
        .output()
        .unwrap();
    success(first, INSTALLED_CODEX);
    let skill = temp.path().join(CODEX);
    let contents = installed_skill(&skill);

    let output = command(&nested)
        .args(["--agent", "codex"])
        .output()
        .unwrap();

    success(
        output,
        "The Mokly skill for Codex is current: .agents/skills/mokly/SKILL.md\n",
    );
    assert_eq!(fs::read_to_string(skill).unwrap(), contents);
}

#[test]
fn replaces_old_mokly_frontmatter_and_keeps_other_files() {
    let temp = checkout();
    let skill = write_skill(
        temp.path(),
        CLAUDE,
        b"---\r\nname: \"mokly\"\r\nmetadata:\r\n  version: old\r\n---\r\nOld content.\r\n",
    );
    let other = skill.with_file_name("notes.md");
    fs::write(&other, "Keep this").unwrap();

    let output = command(temp.path())
        .args(["--agent", "claude"])
        .output()
        .unwrap();

    success(output, INSTALLED_CLAUDE);
    installed_skill(&skill);
    assert_eq!(fs::read_to_string(other).unwrap(), "Keep this");
}

#[test]
fn refuses_a_foreign_skill_and_installs_the_next_target() {
    let temp = checkout();
    let skill = write_skill(temp.path(), CLAUDE, FOREIGN);

    let output = command(temp.path()).output().unwrap();

    assert_eq!(output.status.code(), Some(1));
    assert_eq!(output.stdout, INSTALLED_CODEX.as_bytes());
    assert_eq!(
        output.stderr,
        b"[mokly/agents-install-failed] .claude/skills/mokly/SKILL.md holds another skill. Run with --force to replace it.\n"
    );
    assert_eq!(fs::read(skill).unwrap(), FOREIGN);
    installed_skill(&temp.path().join(CODEX));
}

#[test]
fn refuses_a_mokly_name_in_invalid_front_matter() {
    let cases: &[(&str, &[u8])] = &[
        (
            "unclosed",
            b"---\nname: mokly\nThe closing delimiter is missing.\n",
        ),
        ("duplicate name", b"---\nname: custom\nname: mokly\n---\n"),
        ("invalid UTF-8", b"---\nname: mokly\n---\n\xff"),
    ];
    for &(case, malformed) in cases {
        let temp = checkout();
        let skill = write_skill(temp.path(), CODEX, malformed);
        let output = command(temp.path())
            .args(["--agent", "codex"])
            .output()
            .unwrap();

        assert_eq!(output.status.code(), Some(1), "{case}");
        assert_eq!(output.stdout, b"", "{case}");
        assert_eq!(
            output.stderr,
            b"[mokly/agents-install-failed] .agents/skills/mokly/SKILL.md holds another skill. Run with --force to replace it.\n",
            "{case}"
        );
        assert_eq!(fs::read(skill).unwrap(), malformed, "{case}");
    }
}

#[test]
fn force_replaces_a_foreign_skill() {
    let temp = checkout();
    let skill = write_skill(temp.path(), CLAUDE, FOREIGN);

    let output = command(temp.path())
        .args(["--agent", "claude", "--force"])
        .output()
        .unwrap();

    success(output, INSTALLED_CLAUDE);
    installed_skill(&skill);
}

#[test]
fn selects_only_codex_and_uses_the_current_folder_without_git() {
    let temp = tempfile::tempdir().unwrap();
    assert!(
        temp.path()
            .ancestors()
            .all(|path| !path.join(".git").exists()),
        "the temporary folder must be outside a Git checkout"
    );

    let output = command(temp.path())
        .args(["--agent", "codex"])
        .output()
        .unwrap();

    success(output, INSTALLED_CODEX);
    installed_skill(&temp.path().join(CODEX));
    assert!(!temp.path().join(".claude").exists());
}

#[test]
fn installs_under_home_and_shows_global_paths() {
    let temp = tempfile::tempdir().unwrap();
    let home = tempfile::tempdir().unwrap();

    let output = command(temp.path())
        .arg("--global")
        .env("HOME", home.path())
        .env("USERPROFILE", home.path())
        .output()
        .unwrap();

    success(
        output,
        concat!(
            "Installed the Mokly skill for Claude Code: ~/.claude/skills/mokly/SKILL.md\n",
            "Installed the Mokly skill for Codex: ~/.agents/skills/mokly/SKILL.md\n",
        ),
    );
    installed_skill(&home.path().join(CLAUDE));
    installed_skill(&home.path().join(CODEX));
    assert!(!temp.path().join(CLAUDE).exists());
    assert!(!temp.path().join(CODEX).exists());
}

#[test]
fn keeps_an_unwritable_target_and_installs_the_next_target() {
    for flags in [&[][..], &["--force"][..]] {
        let temp = checkout();
        let blocked = temp.path().join(CLAUDE);
        fs::create_dir_all(&blocked).unwrap();

        let output = command(temp.path()).args(flags).output().unwrap();

        assert_eq!(output.status.code(), Some(1), "{flags:?}");
        assert_eq!(output.stdout, INSTALLED_CODEX.as_bytes(), "{flags:?}");
        assert_eq!(
            String::from_utf8(output.stderr).unwrap(),
            "[mokly/agents-install-failed] Mokly could not write .claude/skills/mokly/SKILL.md: it is a folder\n",
            "{flags:?}"
        );
        assert!(blocked.is_dir());
        assert_eq!(fs::read_dir(blocked.parent().unwrap()).unwrap().count(), 1);
        installed_skill(&temp.path().join(CODEX));
    }
}

fn checkout() -> TempDir {
    let temp = tempfile::tempdir().unwrap();
    fs::create_dir(temp.path().join(".git")).unwrap();
    temp
}

fn command(current: &Path) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .args(["agents", "install"])
        .current_dir(current)
        .env_clear()
        .env("MOKLY_OUTPUT", "plain")
        .env("LC_ALL", "C");
    command
}

fn write_skill(root: &Path, relative: &str, bytes: &[u8]) -> PathBuf {
    let path = root.join(relative);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, bytes).unwrap();
    path
}

fn installed_skill(path: &Path) -> String {
    let text = fs::read_to_string(path).unwrap();
    let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../skills/mokly/SKILL.md");
    assert_eq!(
        text.as_bytes(),
        fs::read(source).unwrap(),
        "{}",
        path.display()
    );
    let mut lines = text.lines();
    assert_eq!(lines.next(), Some("---"));
    assert!(
        lines
            .take_while(|line| *line != "---")
            .any(|line| line == "name: mokly")
    );
    text
}

fn success(output: Output, stdout: &str) {
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    assert_eq!(output.stdout, stdout.as_bytes());
    assert!(stderr.is_empty(), "{stderr}");
}
