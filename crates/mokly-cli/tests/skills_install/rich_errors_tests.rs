//! Rich errors keep each recovery step whole in an 80-column terminal.

use std::process::Command;

use super::{checkout, command, source_skill_names, write_skill};

#[test]
fn an_unknown_skill_names_every_skill_in_the_rich_hint() {
    let temp = checkout();

    let stderr = rich_stderr(command(temp.path()).args(["--skill", "not/a/skill"]));

    assert_eq!(
        stderr,
        format!(
            "✖ The command could not be understood.  [mokly/cli-invalid]\n  invalid value 'not/a/skill' for '--skill <SKILL>'\n  Use one of: {}.\n",
            source_skill_names().join(", ")
        )
    );
}

#[test]
fn an_unknown_agent_names_both_agents_in_the_rich_hint() {
    let temp = checkout();

    let stderr = rich_stderr(command(temp.path()).args(["--agent", "not/an/agent"]));

    assert_eq!(
        stderr,
        concat!(
            "✖ The command could not be understood.  [mokly/cli-invalid]\n",
            "  invalid value 'not/an/agent' for '--agent <AGENT>'\n",
            "  Use one of: claude, codex.\n",
        )
    );
}

#[test]
fn a_long_skill_of_another_tool_keeps_the_force_step_in_the_rich_hint() {
    let temp = checkout();
    write_skill(
        temp.path(),
        ".claude/skills/mokly-design-review/SKILL.md",
        b"---\nname: custom\n---\n",
    );

    let stderr = rich_stderr(command(temp.path()).args([
        "--skill",
        "mokly-design-review",
        "--agent",
        "claude",
    ]));

    assert_eq!(
        stderr,
        concat!(
            "✖ A Mokly skill could not be installed.  [mokly/skills-install-failed]\n",
            "  .claude/skills/mokly-design-review/SKILL.md holds another skill.\n",
            "  Run with --force to replace it.\n",
        )
    );
}

/// Run in rich mode at 80 columns and return standard error after a failure.
/// A known terminal selects the Unicode glyphs on every host. Without one,
/// Windows prints the ASCII fallback, which `output_tests` covers.
fn rich_stderr(command: &mut Command) -> String {
    let output = command
        .env("MOKLY_OUTPUT", "rich")
        .env("TERM", "xterm")
        .env("MOKLY_TEST_STATIC_COLUMNS", "80")
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(output.stdout, b"");
    String::from_utf8(output.stderr).unwrap()
}
