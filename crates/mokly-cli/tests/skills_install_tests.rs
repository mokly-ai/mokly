//! Install the embedded skills through the normal CLI in isolated folders.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use mokly_cli::embedded_skills::{EMBEDDED_SKILLS, EmbeddedSkill};
use tempfile::TempDir;

#[path = "skills_install/existing_tests.rs"]
mod existing_tests;

#[cfg(unix)]
#[path = "skills_install/permissions_tests.rs"]
mod permissions_tests;

const CLAUDE: &str = ".claude/skills/mokly/SKILL.md";
const CODEX: &str = ".agents/skills/mokly/SKILL.md";
const INSTALLED_CLAUDE: &str =
    "Installed the mokly skill for Claude Code: .claude/skills/mokly/SKILL.md\n";
const INSTALLED_CODEX: &str =
    "Installed the mokly skill for Codex: .agents/skills/mokly/SKILL.md\n";
const AGENTS: [(&str, &str); 2] = [
    ("Claude Code", ".claude/skills"),
    ("Codex", ".agents/skills"),
];

#[test]
fn installs_all_skills_at_the_nearest_git_entry_without_loading_configuration() {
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

    let names = embedded_names();
    success(output, &installed_lines(&names, &AGENTS));
    assert_installed_skills(&checkout, &names);
    assert!(!temp.path().join(".claude").exists());
    assert!(!nested.join(".agents").exists());
}

#[test]
fn installs_only_the_mokly_skill_for_both_agents() {
    let temp = checkout();

    let output = mokly_command(temp.path()).output().unwrap();

    success(output, &format!("{INSTALLED_CLAUDE}{INSTALLED_CODEX}"));
    assert_installed_skills(temp.path(), &["mokly"]);
}

#[test]
fn an_unknown_skill_lists_the_embedded_names_and_writes_nothing() {
    let temp = checkout();

    let output = command(temp.path())
        .args(["--skill", "not/a/skill"])
        .output()
        .unwrap();

    assert_eq!(output.status.code(), Some(1));
    assert_eq!(output.stdout, b"");
    assert_eq!(
        String::from_utf8(output.stderr).unwrap(),
        format!(
            "[mokly/cli-invalid] invalid value 'not/a/skill' for '--skill <SKILL>' [possible values: {}]\n",
            embedded_names().join(", ")
        )
    );
    assert!(!temp.path().join(".claude").exists());
    assert!(!temp.path().join(".agents").exists());
}

#[test]
fn reports_identical_bytes_as_current() {
    let temp = checkout();
    let nested = temp.path().join("nested");
    fs::create_dir(&nested).unwrap();
    let first = mokly_command(&nested)
        .args(["--agent", "codex"])
        .output()
        .unwrap();
    success(first, INSTALLED_CODEX);
    let skill = temp.path().join(CODEX);
    let contents = installed_skill(&skill);

    let output = mokly_command(&nested)
        .args(["--agent", "codex"])
        .output()
        .unwrap();

    success(
        output,
        "The mokly skill for Codex is current: .agents/skills/mokly/SKILL.md\n",
    );
    assert_eq!(fs::read(skill).unwrap(), contents);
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

    let output = mokly_command(temp.path())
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

    let output = mokly_command(temp.path())
        .arg("--global")
        .env("HOME", home.path())
        .env("USERPROFILE", home.path())
        .output()
        .unwrap();

    success(
        output,
        concat!(
            "Installed the mokly skill for Claude Code: ~/.claude/skills/mokly/SKILL.md\n",
            "Installed the mokly skill for Codex: ~/.agents/skills/mokly/SKILL.md\n",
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

        let output = mokly_command(temp.path()).args(flags).output().unwrap();

        assert_eq!(output.status.code(), Some(1), "{flags:?}");
        assert_eq!(output.stdout, INSTALLED_CODEX.as_bytes(), "{flags:?}");
        assert_eq!(
            String::from_utf8(output.stderr).unwrap(),
            "[mokly/skills-install-failed] Mokly could not write .claude/skills/mokly/SKILL.md: it is a folder\n",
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
        .args(["skills", "install"])
        .current_dir(current)
        .env_clear()
        .env("MOKLY_OUTPUT", "plain")
        .env("LC_ALL", "C");
    command
}

fn mokly_command(current: &Path) -> Command {
    let mut command = command(current);
    command.args(["--skill", "mokly"]);
    command
}

fn write_skill(root: &Path, relative: &str, bytes: &[u8]) -> PathBuf {
    let path = root.join(relative);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, bytes).unwrap();
    path
}

fn embedded_names() -> Vec<&'static str> {
    EMBEDDED_SKILLS.iter().map(EmbeddedSkill::name).collect()
}

fn installed_lines(names: &[&str], agents: &[(&str, &str)]) -> String {
    names
        .iter()
        .flat_map(|name| {
            agents.iter().map(move |(agent, folder)| {
                format!("Installed the {name} skill for {agent}: {folder}/{name}/SKILL.md\n")
            })
        })
        .collect()
}

fn assert_installed_skills(root: &Path, names: &[&str]) {
    for (_, folder) in AGENTS {
        let folder = root.join(folder);
        let mut installed: Vec<_> = fs::read_dir(&folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect();
        installed.sort_unstable();
        assert_eq!(installed, names, "{}", folder.display());
        for name in names {
            installed_skill(&folder.join(name).join("SKILL.md"));
        }
    }
}

fn installed_skill(path: &Path) -> Vec<u8> {
    let name = path.parent().unwrap().file_name().unwrap();
    let source = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../skills")
        .join(name)
        .join("SKILL.md");
    let bytes = fs::read(path).unwrap();
    assert_eq!(bytes, fs::read(source).unwrap(), "{}", path.display());
    bytes
}

fn success(output: Output, stdout: &str) {
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    assert_eq!(String::from_utf8(output.stdout).unwrap(), stdout);
    assert!(stderr.is_empty(), "{stderr}");
}
