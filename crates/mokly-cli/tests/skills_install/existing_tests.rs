//! Replacement and refusal of existing agent skill files.

use std::fs;

use super::{
    CLAUDE, CODEX, INSTALLED_CLAUDE, checkout, command, installed_lines, installed_skill,
    mokly_command, source_skill_names, success, write_skill,
};

const FOREIGN: &[u8] = b"---\nname: custom\nmetadata:\n  name: mokly\n---\n";

#[test]
fn replaces_each_matching_name_and_keeps_other_files() {
    let temp = checkout();
    let names = source_skill_names();
    for name in &names {
        write_skill(
            temp.path(),
            &format!(".claude/skills/{name}/SKILL.md"),
            format!(
                "---\r\nname: {name:?}\r\nmetadata:\r\n  version: old\r\n---\r\nOld content.\r\n"
            )
            .as_bytes(),
        );
    }
    let other = temp.path().join(CLAUDE).with_file_name("notes.md");
    fs::write(&other, "Keep this").unwrap();

    let output = command(temp.path())
        .args(["--agent", "claude"])
        .output()
        .unwrap();

    success(
        output,
        &installed_lines(&names, &[("Claude Code", ".claude/skills")]),
    );
    for name in names {
        installed_skill(
            &temp
                .path()
                .join(".claude/skills")
                .join(name)
                .join("SKILL.md"),
        );
    }
    assert_eq!(fs::read_to_string(other).unwrap(), "Keep this");
}

#[test]
fn refuses_a_foreign_skill_and_installs_the_next_target() {
    let temp = checkout();
    let names = source_skill_names();
    let foreign_skills: Vec<_> = names
        .iter()
        .map(|name| {
            let bytes = if *name == "mokly" {
                FOREIGN
            } else {
                b"---\nname: mokly\n---\n"
            };
            let path = write_skill(
                temp.path(),
                &format!(".claude/skills/{name}/SKILL.md"),
                bytes,
            );
            (path, bytes)
        })
        .collect();

    let output = command(temp.path()).output().unwrap();

    assert_eq!(output.status.code(), Some(1));
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        installed_lines(&names, &[("Codex", ".agents/skills")])
    );
    let errors: String = names.iter().map(|name| {
        format!("[mokly/skills-install-failed] .claude/skills/{name}/SKILL.md holds another skill. Run with --force to replace it.\n")
    }).collect();
    assert_eq!(String::from_utf8(output.stderr).unwrap(), errors);
    for (path, bytes) in foreign_skills {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
    for name in names {
        installed_skill(
            &temp
                .path()
                .join(".agents/skills")
                .join(name)
                .join("SKILL.md"),
        );
    }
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
        let output = mokly_command(temp.path())
            .args(["--agent", "codex"])
            .output()
            .unwrap();

        assert_eq!(output.status.code(), Some(1), "{case}");
        assert_eq!(output.stdout, b"", "{case}");
        assert_eq!(
            output.stderr,
            b"[mokly/skills-install-failed] .agents/skills/mokly/SKILL.md holds another skill. Run with --force to replace it.\n",
            "{case}"
        );
        assert_eq!(fs::read(skill).unwrap(), malformed, "{case}");
    }
}

#[test]
fn force_replaces_a_foreign_skill() {
    let temp = checkout();
    let skill = write_skill(temp.path(), CLAUDE, FOREIGN);

    let output = mokly_command(temp.path())
        .args(["--agent", "claude", "--force"])
        .output()
        .unwrap();

    success(output, INSTALLED_CLAUDE);
    installed_skill(&skill);
}
