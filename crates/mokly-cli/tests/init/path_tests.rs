//! The CLI checks the full write set and reports typed errors before it writes.

use std::fs;
#[cfg(unix)]
use std::os::unix::fs::symlink;

use super::fixture::{AGENT, CLAUDE, CONFIG, Fixture, HTML, MANIFEST, SKILL, failure, stderr};
#[cfg(unix)]
use super::fixture::{SKILL_BYTES, success};

#[test]
fn init_rejects_invalid_cli_options_before_reading_the_package() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"malformed");
    for args in [
        &["--config"][..],
        &["--config="],
        &["--config", "-config"],
        &["--config=a", "--config=b"],
        &["--screen"],
        &["--screen="],
        &["--screen=vue"],
        &["--screen=html", "--screen=react"],
        &["--no-agent-files=false"],
        &["--no-agent-files", "--no-agent-files"],
        &["--debug-timings"],
        &["--other"],
    ] {
        let result = fixture.init(".", "plain", args);
        failure(&result, "cli-invalid", args[0].split('=').next().unwrap());
    }
    assert_eq!(fixture.read(MANIFEST), b"malformed");
    fixture.absent(CONFIG);
}

#[test]
fn init_rejects_invalid_package_objects_before_writing() {
    for (package, detail) in [
        ("[]", "package.json must be a JSON object"),
        ("{\"name\":}", "package.json must be valid JSON"),
        (
            "{\"dependencies\":null}",
            "dependencies must be a JSON object",
        ),
        (
            "{\"devDependencies\":[]}",
            "devDependencies must be a JSON object",
        ),
        ("{\"scripts\":true}", "scripts must be a JSON object"),
    ] {
        let fixture = Fixture::new();
        fixture.write(MANIFEST, package);
        let result = fixture.init(".", "plain", &[]);
        failure(&result, "init-package-invalid", detail);
        assert_eq!(fixture.read(MANIFEST), package.as_bytes());
        fixture.absent(CONFIG);
        fixture.absent(".gitignore");
        fixture.absent(AGENT);
    }
}

#[test]
fn init_rejects_a_write_path_conflict_without_partial_setup() {
    for (conflict, existing_config, cwd, reported) in [
        (CONFIG, true, ".", CONFIG.to_owned()),
        (CLAUDE, false, ".", CLAUDE.to_owned()),
        (CLAUDE, false, "subdir", format!("../{CLAUDE}")),
    ] {
        let fixture = Fixture::new();
        fixture.write(MANIFEST, b"{}\n");
        if cwd != "." {
            fixture.git();
            fs::create_dir(fixture.root.join(cwd)).unwrap();
        }
        fs::create_dir_all(fixture.root.join(conflict)).unwrap();
        let result = fixture.init(cwd, "plain", &[]);
        let message = failure(&result, "init-path-conflict", "expected a regular file");
        assert_eq!(
            message,
            format!(
                "[mokly/init-path-conflict] {reported}: expected a regular file or a missing path\n"
            ),
            "{message}"
        );
        assert_eq!(fixture.read(MANIFEST), b"{}\n");
        assert!(fixture.root.join(conflict).is_dir());
        assert_eq!(fixture.root.join(CONFIG).exists(), existing_config);
        fixture.absent(HTML);
        fixture.absent("subdir/mokly.config.json");
        fixture.absent("subdir/specs/welcome.screen.html");
        fixture.absent(".gitignore");
        fixture.absent(AGENT);
        fixture.absent("AGENTS.md");
    }
}

#[test]
fn init_checks_the_packaged_skill_before_writing_any_setup_file() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"{}\n");
    fixture.write(SKILL, b"a checkout source skill is not the installed one");
    fs::remove_file(fixture.package.join(SKILL)).unwrap();
    let result = fixture.init(".", "plain", &[]);
    failure(&result, "init-path-conflict", "SKILL.md");
    assert_eq!(fixture.read(MANIFEST), b"{}\n");
    fixture.absent(CONFIG);
    fixture.absent(AGENT);
}

#[cfg(unix)]
#[test]
fn init_preserves_an_in_tree_file_symlink_and_updates_its_target_whole() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"{}\n");
    fixture.write("original-skill.md", b"old skill");
    let link = fixture.root.join(AGENT);
    fs::create_dir_all(link.parent().unwrap()).unwrap();
    let target = fixture.root.join("original-skill.md");
    symlink(&target, &link).unwrap();
    let previous = fs::File::open(&target).unwrap();
    let result = fixture.init(".", "plain", &[]);
    assert!(success(&result).contains("\nWrote .agents/skills/mokly/SKILL.md\n"));
    assert_eq!(fs::read_link(link).unwrap(), target);
    assert_eq!(fixture.read("original-skill.md"), SKILL_BYTES);
    assert_eq!(std::io::read_to_string(previous).unwrap(), "old skill");
}

#[cfg(unix)]
#[test]
fn init_rejects_external_and_dangling_links_before_writing() {
    for linked in ["outside file", "absent target"] {
        let fixture = Fixture::new();
        fixture.write(MANIFEST, b"{}\n");
        let outside = fixture.package.join(linked);
        if linked == "outside file" {
            fs::write(&outside, b"outside bytes").unwrap();
        }
        let link = fixture.root.join(CLAUDE);
        fs::create_dir_all(link.parent().unwrap()).unwrap();
        symlink(&outside, &link).unwrap();
        let result = fixture.init(".", "plain", &[]);
        failure(&result, "init-path-conflict", "SKILL.md");
        assert_eq!(fs::read_link(link).unwrap(), outside);
        assert_eq!(fixture.read(MANIFEST), b"{}\n");
        fixture.absent(CONFIG);
        fixture.absent(AGENT);
    }
}

#[cfg(unix)]
#[test]
fn init_rejects_a_config_directory_symlink_that_leaves_the_checkout() {
    let fixture = Fixture::new();
    fixture.git();
    fs::write(fixture.package.join(MANIFEST), b"{}\n").unwrap();
    symlink(&fixture.package, fixture.root.join("external")).unwrap();
    let result = fixture.init(
        ".",
        "plain",
        &["--config=external/config.json", "--no-agent-files"],
    );
    failure(&result, "init-path-conflict", "leaves the project root");
    assert!(!fixture.package.join("config.json").exists());
    assert_eq!(fs::read(fixture.package.join(MANIFEST)).unwrap(), b"{}\n");
    fixture.absent(".gitignore");
}

#[test]
fn init_reports_rich_errors_with_their_recovery_hints() {
    let fixture = Fixture::new();
    for (code, headline, hint) in [
        (
            "init-package-missing",
            "No package.json was found.",
            "Run `npm init -y`, or pass `--config` inside a package.",
        ),
        (
            "init-package-invalid",
            "The package.json file is invalid.",
            "Fix the reported package.json and retry.",
        ),
        (
            "init-path-conflict",
            "A setup file could not be written.",
            "Move or fix the reported path and retry.",
        ),
    ] {
        let result = fixture.init(".", "rich", &[]);
        assert_eq!(result.status.code(), Some(1));
        assert_eq!(result.stdout, b"");
        let text = stderr(&result);
        assert!(
            text.starts_with(&format!("✖ {headline}  [mokly/{code}]\n")),
            "{text}"
        );
        assert!(text.ends_with(&format!("  {hint}\n")), "{text}");
        match code {
            "init-package-missing" => fixture.write(MANIFEST, "invalid"),
            "init-package-invalid" => {
                fixture.write(MANIFEST, "{}");
                fs::create_dir(fixture.root.join(CONFIG)).unwrap();
            }
            _ => {}
        }
    }
}
