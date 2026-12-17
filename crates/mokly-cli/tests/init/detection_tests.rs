//! Config and package search, manager selection, and screen detection.

use std::fs;

use serde_json::json;

use super::fixture::{CONFIG, Fixture, HTML, MANIFEST, REACT, failure, stderr, success};

#[test]
fn init_walks_from_a_new_config_directory_and_names_the_package_in_its_steps() {
    let fixture = Fixture::new();
    fixture.git();
    fixture.write(
        MANIFEST,
        b"{\"name\":\"workspace\",\"workspaces\":[\"apps/*\"]}",
    );
    fixture.write(CONFIG, b"another configuration");
    fixture.write("apps/web app/package.json", b"{\"name\":\"web\"}\n");
    fixture.write("pnpm-lock.yaml", b"");
    fixture.write("yarn.lock", b"");
    let config = "apps/web app/setup/my config.json";
    let result = fixture.init(".", "rich", &["--config", config]);
    assert_eq!(
        success(&result),
        "Wrote apps/web app/setup/my config.json\nWrote apps/web app/setup/specs/welcome.screen.html\nWrote .gitignore\nWrote apps/web app/package.json\nWrote .agents/skills/mokly/SKILL.md\nWrote .claude/skills/mokly/SKILL.md\nWrote AGENTS.md\n\nNext steps:\n1. Install dependencies in apps/web app: pnpm install\n2. Read the Mokly skill: .agents/skills/mokly/SKILL.md\n3. Check the catalogue in apps/web app: pnpm run mokly:check\n"
    );
    assert_eq!(stderr(&result), "");
    assert_eq!(fixture.read(config), b"{\n  \"$schema\": \"../node_modules/@mokly/mokly/config.schema.json\",\n  \"repoRoot\": \"../../..\"\n}\n");
    let package = fixture.json("apps/web app/package.json");
    assert_eq!(
        package["scripts"]["mokly"],
        "mokly serve --config \"setup/my config.json\""
    );
    assert_eq!(
        package["scripts"]["mokly:check"],
        "mokly build --strict --no-changes --config \"setup/my config.json\""
    );
    assert_eq!(fixture.read(CONFIG), b"another configuration");
    assert_eq!(
        fixture.read(MANIFEST),
        b"{\"name\":\"workspace\",\"workspaces\":[\"apps/*\"]}"
    );
    assert_eq!(
        fixture.read(".gitignore"),
        b"mokly-static/\n.mokly-export-reservations/\n"
    );
    fixture.absent("apps/web app/setup/.gitignore");
}

#[test]
fn init_prints_parent_relative_paths_when_run_below_the_package() {
    let fixture = Fixture::new();
    fixture.git();
    fixture.write(MANIFEST, b"{}");
    fixture.write(CONFIG, b"existing config at the root");
    fs::create_dir(fixture.root.join("subdir")).unwrap();
    let result = fixture.init("subdir", "plain", &[]);
    let output = success(&result);
    assert!(output.contains(
        "Wrote ../.gitignore\nWrote ../package.json\nWrote ../.agents/skills/mokly/SKILL.md\n"
    ));
    assert!(output.ends_with("1. Install dependencies in ..: npm install\n2. Read the Mokly skill: ../.agents/skills/mokly/SKILL.md\n3. Check the catalogue in ..: npm run mokly:check\n"));
    assert_eq!(
        fixture.json("subdir/mokly.config.json"),
        json!({"$schema": "../node_modules/@mokly/mokly/config.schema.json", "repoRoot": ".."})
    );
    assert_eq!(
        fixture.json(MANIFEST)["scripts"]["mokly"],
        "mokly serve --config subdir/mokly.config.json"
    );
    assert_eq!(fixture.read(CONFIG), b"existing config at the root");
}

#[test]
fn init_preserves_an_assigned_config_path_that_starts_with_a_hyphen() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"{}");
    let result = fixture.init(".", "plain", &["--config=-first.json", "--no-agent-files"]);
    assert!(success(&result).starts_with("Wrote -first.json\n"));
    assert_eq!(
        fixture.json(MANIFEST)["scripts"]["mokly:check"],
        "mokly build --strict --no-changes --config ./-first.json"
    );
    assert_eq!(
        fixture.json("-first.json"),
        json!({"$schema": "./node_modules/@mokly/mokly/config.schema.json"})
    );
    fixture.absent(CONFIG);
}

#[test]
fn init_stops_package_search_at_the_project_root_without_git() {
    let fixture = Fixture::new();
    fixture.write(MANIFEST, b"{}\n");
    let result = fixture.init(
        ".",
        "plain",
        &["--config", "app/setup/config.json", "--no-agent-files"],
    );
    failure(&result, "init-package-missing", "package.json");
    fixture.absent("app");
    fixture.absent(".gitignore");
    assert_eq!(fixture.read(MANIFEST), b"{}\n");
}

#[test]
fn init_selects_the_nearest_lockfile_then_the_documented_tie_order() {
    for (files, manager) in [
        (
            &[
                "bun.lock",
                "pnpm-lock.yaml",
                "yarn.lock",
                "package-lock.json",
            ][..],
            "bun",
        ),
        (&["bun.lockb", "pnpm-lock.yaml"][..], "bun"),
        (
            &["yarn.lock", "app/package-lock.json", "app/yarn.lock"][..],
            "yarn",
        ),
        (&["bun.lock", "app/npm-shrinkwrap.json"][..], "npm"),
        (&["pnpm-lock.yaml", "app/package-lock.json"][..], "npm"),
    ] {
        let fixture = Fixture::new();
        fixture.git();
        fixture.write("app/package.json", b"{}");
        for file in files {
            fixture.write(file, b"");
        }
        let result = fixture.init("app", "plain", &["--no-agent-files"]);
        assert!(success(&result).ends_with(&format!("1. Install dependencies: {manager} install\n2. Check the catalogue: {manager} run mokly:check\n")), "{files:?}");
        assert_eq!(stderr(&result), "");
    }
}

#[test]
fn init_uses_both_react_ranges_and_honors_the_screen_override() {
    let supported = json!({"dependencies": {"react": "19.1 - 20 || ^21"}, "devDependencies": {"react-dom": ">=19.0.0 <20"}});
    for (package, flags, screen) in [
        (supported.clone(), &[][..], REACT),
        (supported, &["--screen", "html"][..], HTML),
        (json!({}), &["--screen=react"][..], REACT),
        (json!({"dependencies": {"react": "^19.0.0"}}), &[][..], HTML),
        (
            json!({"devDependencies": {"react-dom": "^19.0.0"}}),
            &[][..],
            HTML,
        ),
        (
            json!({"dependencies": {"react": "^18 || ^19", "react-dom": "^19"}}),
            &[][..],
            HTML,
        ),
        (
            json!({"dependencies": {"react": "^19", "react-dom": "^19.0.0-rc.0"}}),
            &[][..],
            HTML,
        ),
        (
            json!({"dependencies": {"react": "^19", "react-dom": "latest"}}),
            &[][..],
            HTML,
        ),
        (
            json!({"dependencies": {"react": ">= 19 <=19", "react-dom": "19 - *"}}),
            &[][..],
            REACT,
        ),
        (
            json!({"dependencies": {"react": "^19 junk", "react-dom": "^19"}}),
            &[][..],
            HTML,
        ),
        (
            json!({"peerDependencies": {"react": "19", "react-dom": "19"}}),
            &[][..],
            HTML,
        ),
    ] {
        let fixture = Fixture::new();
        fixture.write(MANIFEST, package.to_string());
        let mut args = vec!["--no-agent-files"];
        args.extend_from_slice(flags);
        let result = fixture.init(".", "plain", &args);
        assert!(
            success(&result).contains(&format!("Wrote {screen}\n")),
            "{package} {flags:?}"
        );
        assert_eq!(stderr(&result), "");
        let other = if screen == HTML { REACT } else { HTML };
        fixture.absent(other);
        let source = String::from_utf8(fixture.read(screen)).unwrap();
        let expected = if screen == REACT { (1, 2) } else { (0, 0) };
        assert_eq!(
            (
                source.matches("export default defineScreen(").count(),
                source
                    .lines()
                    .filter(|line| line.starts_with("import "))
                    .count()
            ),
            expected
        );
    }
}
