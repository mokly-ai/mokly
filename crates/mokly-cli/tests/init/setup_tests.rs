//! Setup writes, exact reporting, and preservation across reruns.

use std::fs;
#[cfg(unix)]
use std::io::Read;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::Path;

use mokly_cli::version::VERSION;

use super::fixture::{
    AGENT, CLAUDE, CONFIG, Fixture, HTML, MANIFEST, REACT, SKILL, SKILL_BYTES, stderr, success,
};
use super::links::link_directory;

const BLOCK: &str = "<!-- mokly:start -->\n\n## Mokly\n\nThis repository keeps its mockups as code with Mokly. Before you add or\nchange a mockup or the Mokly configuration, read the Mokly skill at\n`.agents/skills/mokly/SKILL.md`. After each change, run the `mokly:check`\nscript and fix every error until it passes.\n\n<!-- mokly:end -->\n";

#[cfg(unix)]
#[test]
fn init_new_files_follow_the_umask_and_replacements_preserve_permissions() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"{}\n");
    fs::set_permissions(
        fixture.root.join(MANIFEST),
        fs::Permissions::from_mode(0o751),
    )
    .unwrap();
    let mut previous_manifest = fs::File::open(fixture.root.join(MANIFEST)).unwrap();
    fixture.write("control.txt", b"control\n");
    let created_mode = fs::metadata(fixture.root.join("control.txt"))
        .unwrap()
        .permissions()
        .mode()
        & 0o7777;
    let result = fixture.init(".", "plain", &[]);
    success(&result);
    assert_eq!(stderr(&result), "");
    assert_eq!(
        fs::metadata(fixture.root.join(MANIFEST))
            .unwrap()
            .permissions()
            .mode()
            & 0o7777,
        0o751
    );
    assert_eq!(fixture.json(MANIFEST)["scripts"]["mokly"], "mokly serve");
    let mut previous_bytes = String::new();
    previous_manifest
        .read_to_string(&mut previous_bytes)
        .unwrap();
    assert_eq!(previous_bytes, "{}\n");
    for file in [CONFIG, HTML, ".gitignore", AGENT, CLAUDE, "AGENTS.md"] {
        assert_eq!(
            fs::metadata(fixture.root.join(file))
                .unwrap()
                .permissions()
                .mode()
                & 0o7777,
            created_mode,
            "{file} must have the permissions of a plain file create"
        );
    }
}

#[test]
fn init_starters_pass_a_strict_build_with_installed_dependencies() {
    let workspace =
        dunce::canonicalize(Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")).unwrap();
    for manifest in [
        r#"{}"#,
        r#"{"dependencies":{"react":"^19.0.0","react-dom":"^19.0.0"}}"#,
    ] {
        let fixture = Fixture::new();
        fixture.git();
        fixture.write(MANIFEST, manifest);
        link_directory(
            &workspace.join("node_modules"),
            &fixture.root.join("node_modules"),
        );
        let initialized = fixture.init(".", "plain", &["--no-agent-files"]);
        success(&initialized);
        let built = fixture
            .command(".", "plain")
            .args(["build", "--strict", "--no-changes"])
            .env("MOKLY_PACKAGE_ROOT", workspace.join("packages/mokly"))
            .env("MOKLY_VIEWER_DIST", workspace.join("packages/viewer/dist"))
            .env_remove("MOKLY_SIDECARS")
            .env_remove("MOKLY_NODE_EXECUTABLE")
            .output()
            .unwrap();
        success(&built);
        assert_eq!(stderr(&built), "");
        assert!(fixture.root.join("mokly-static/index.html").is_file());
    }
}

#[test]
fn init_writes_the_html_setup_and_keeps_every_file_on_an_identical_rerun() {
    for (ignored, expected) in [
        (
            b"node_modules/".as_slice(),
            b"node_modules/\nmokly-static/\n.mokly-export-reservations/\n".as_slice(),
        ),
        (
            b"/mokly-static/\r\nnode_modules/\xff".as_slice(),
            b"/mokly-static/\r\nnode_modules/\xff\r\n.mokly-export-reservations/\r\n".as_slice(),
        ),
        (
            b".mokly-export-reservations/\r\nnode_modules/".as_slice(),
            b".mokly-export-reservations/\r\nnode_modules/\r\nmokly-static/\r\n".as_slice(),
        ),
    ] {
        let fixture = Fixture::new();
        fixture.write(
            MANIFEST,
            b"{\r\n\t\"name\": \"consumer\",\r\n\t\"opaque\": 9007199254740993123456789\r\n}\r\n",
        );
        fixture.write(".gitignore", ignored);
        fixture.write("AGENTS.md", b"Existing instructions.\xff");
        let first = fixture.init(".", "plain", &[]);
        assert_eq!(
            success(&first),
            "Wrote mokly.config.json\nWrote specs/welcome.screen.html\nWrote .gitignore\nWrote package.json\nWrote .agents/skills/mokly/SKILL.md\nWrote .claude/skills/mokly/SKILL.md\nWrote AGENTS.md\n\nNext steps:\n1. Install dependencies: npm install\n2. Read the Mokly skill: .agents/skills/mokly/SKILL.md\n3. Check the catalogue: npm run mokly:check\n"
        );
        assert_eq!(stderr(&first), "");
        assert_eq!(
            fixture.read(CONFIG),
            b"{\n  \"$schema\": \"./node_modules/@mokly/mokly/config.schema.json\"\n}\n"
        );
        let welcome = fixture.read(HTML);
        assert!(welcome.starts_with(b"---\ntitle: "));
        assert!(welcome.ends_with(b"</main>\n"));
        fixture.absent(REACT);
        assert_eq!(fixture.read(".gitignore"), expected, "{ignored:?}");
        assert_eq!(fixture.read(MANIFEST), format!(
            "{{\r\n\t\"name\": \"consumer\",\r\n\t\"opaque\": 9007199254740993123456789,\r\n\t\"devDependencies\": {{\r\n\t\t\"@mokly/mokly\": \"^{VERSION}\"\r\n\t}},\r\n\t\"scripts\": {{\r\n\t\t\"mokly\": \"mokly serve\",\r\n\t\t\"mokly:check\": \"mokly build --strict --no-changes\"\r\n\t}}\r\n}}\r\n"
        ).as_bytes());
        assert_eq!(fixture.read(AGENT), SKILL_BYTES);
        assert_eq!(fixture.read(CLAUDE), SKILL_BYTES);
        assert_eq!(
            fixture.read("AGENTS.md"),
            [b"Existing instructions.\xff\n\n", BLOCK.as_bytes()].concat()
        );
        let before: Vec<_> = [
            CONFIG,
            HTML,
            ".gitignore",
            MANIFEST,
            AGENT,
            CLAUDE,
            "AGENTS.md",
        ]
        .map(|file| {
            (
                file,
                fixture.read(file),
                fs::metadata(fixture.root.join(file))
                    .unwrap()
                    .modified()
                    .unwrap(),
            )
        })
        .into();
        let rerun = fixture.init(".", "rich", &["--screen=react"]);
        assert_eq!(
            success(&rerun),
            "Kept mokly.config.json\nKept .gitignore\nKept package.json\nKept .agents/skills/mokly/SKILL.md\nKept .claude/skills/mokly/SKILL.md\nKept AGENTS.md\n\nNext steps:\n1. Install dependencies: npm install\n2. Read the Mokly skill: .agents/skills/mokly/SKILL.md\n3. Check the catalogue: npm run mokly:check\n"
        );
        assert_eq!(stderr(&rerun), "");
        fixture.absent(REACT);
        for (file, bytes, modified) in before {
            assert_eq!(fixture.read(file), bytes, "{file}");
            assert_eq!(
                fs::metadata(fixture.root.join(file))
                    .unwrap()
                    .modified()
                    .unwrap(),
                modified,
                "{file}"
            );
        }
    }
}

#[test]
fn init_refreshes_skills_and_one_block_without_replacing_user_setup() {
    let fixture = Fixture::new();
    fixture.write(CONFIG, b"user config bytes");
    fixture.write(HTML, b"user screen bytes");
    fixture.write(MANIFEST, b"{\"dependencies\":{\"@mokly/mokly\":\"^77.0.0\"},\"scripts\":{\"mokly\":\"custom serve\",\"mokly:check\":\"custom check\"}}");
    fixture.write(
        ".gitignore",
        b"/mokly-static/\r\n/.mokly-export-reservations/\r\nnode_modules/",
    );
    fixture.write(AGENT, b"older agent skill");
    fixture.write(CLAUDE, b"older Claude skill");
    fixture.write(
        "AGENTS.md",
        b"before\r\n<!-- mokly:start -->\r\nOld block\r\n<!-- mokly:end -->\r\n\r\nafter\xff",
    );
    let result = fixture.init(".", "plain", &[]);
    assert!(success(&result).starts_with("Kept mokly.config.json\nKept .gitignore\nKept package.json\nWrote .agents/skills/mokly/SKILL.md\nWrote .claude/skills/mokly/SKILL.md\nWrote AGENTS.md\n"));
    assert_eq!(stderr(&result), "");
    assert_eq!(fixture.read(CONFIG), b"user config bytes");
    assert_eq!(fixture.read(HTML), b"user screen bytes");
    assert_eq!(fixture.read(MANIFEST), b"{\"dependencies\":{\"@mokly/mokly\":\"^77.0.0\"},\"scripts\":{\"mokly\":\"custom serve\",\"mokly:check\":\"custom check\"}}");
    assert_eq!(
        fixture.read(".gitignore"),
        b"/mokly-static/\r\n/.mokly-export-reservations/\r\nnode_modules/"
    );
    assert_eq!(fixture.read(AGENT), SKILL_BYTES);
    assert_eq!(fixture.read(CLAUDE), SKILL_BYTES);
    assert_eq!(
        fixture.read("AGENTS.md"),
        [b"before\r\n", BLOCK.as_bytes(), b"\r\nafter\xff"].concat()
    );
}

#[test]
fn init_keeps_a_screen_and_script_when_the_config_is_missing() {
    let fixture = Fixture::new();
    fixture.write(HTML, b"authored screen");
    fixture.write(MANIFEST, b"{\"scripts\":{\"mokly\":\"serve local\"},\"devDependencies\":{\"@mokly/mokly\":\"^55.0.0\"}}");
    let result = fixture.init(".", "plain", &["--no-agent-files"]);
    assert!(
        success(&result)
            .starts_with("Wrote mokly.config.json\nWrote .gitignore\nWrote package.json\n")
    );
    assert_eq!(stderr(&result), "");
    assert_eq!(fixture.read(HTML), b"authored screen");
    assert_eq!(fixture.read(MANIFEST), b"{\"scripts\":{\"mokly\":\"serve local\",\"mokly:check\":\"mokly build --strict --no-changes\"},\"devDependencies\":{\"@mokly/mokly\":\"^55.0.0\"}}");
}

#[test]
fn init_warns_and_preserves_ambiguous_agent_block_markers() {
    for (mode, prefix) in [("plain", "[mokly/warning] "), ("rich", "  ! ")] {
        for contents in [
            "<!-- mokly:start -->\n",
            "<!-- mokly:end -->\n",
            "<!-- mokly:start -->\n<!-- mokly:end -->\n<!-- mokly:start -->\n<!-- mokly:end -->\n",
        ] {
            let fixture = Fixture::new();
            fixture.write(MANIFEST, b"{}");
            fixture.write("AGENTS.md", contents);
            let result = fixture.init(".", mode, &[]);
            assert!(success(&result).contains("\nKept AGENTS.md\n"));
            assert_eq!(
                stderr(&result),
                format!(
                    "{prefix}AGENTS.md: kept the file because its Mokly block markers are incomplete or repeated.\n"
                )
            );
            assert_eq!(fixture.read("AGENTS.md"), contents.as_bytes());
            assert_eq!(fixture.read(AGENT), SKILL_BYTES);
            assert_eq!(fixture.read(CLAUDE), SKILL_BYTES);
        }
    }
}

#[test]
fn init_reuses_the_empty_line_before_an_appended_agent_block() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"{}");
    let instructions = b"Existing instructions.\r\n\r\n";
    fixture.write("AGENTS.md", instructions);
    let result = fixture.init(".", "plain", &[]);
    assert!(success(&result).contains("\nWrote AGENTS.md\n"));
    assert_eq!(stderr(&result), "");
    assert_eq!(
        fixture.read("AGENTS.md"),
        [instructions, BLOCK.as_bytes()].concat()
    );
}

#[test]
fn init_without_agent_files_leaves_existing_agent_paths_alone() {
    let fixture = Fixture::new();
    fs::remove_file(fixture.package.join(SKILL)).unwrap();
    fixture.write(MANIFEST, b"{}\n");
    fixture.write("AGENTS.md", b"<!-- mokly:start -->\n");
    fs::create_dir_all(fixture.root.join(AGENT)).unwrap();
    let result = fixture.init(".", "rich", &["--no-agent-files"]);
    assert_eq!(
        success(&result),
        "Wrote mokly.config.json\nWrote specs/welcome.screen.html\nWrote .gitignore\nWrote package.json\n\nNext steps:\n1. Install dependencies: npm install\n2. Check the catalogue: npm run mokly:check\n"
    );
    assert_eq!(stderr(&result), "");
    assert_eq!(fixture.read("AGENTS.md"), b"<!-- mokly:start -->\n");
    assert!(fixture.root.join(AGENT).is_dir());
    fixture.absent(CLAUDE);
}
