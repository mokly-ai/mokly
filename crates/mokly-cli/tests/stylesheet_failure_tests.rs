//! Each step of a build prints a stylesheet failure with its catalogued text, and a base with
//! such a failure makes Changes unavailable.

use std::path::Path;

use tempfile::TempDir;

#[expect(
    dead_code,
    reason = "these builds need the base fixture and the configured command"
)]
mod changes_support;
#[path = "changes_support/links.rs"]
mod links;
use changes_support::{base, git, run_configured, write};
use links::link_directory;

const REVIEW: &str = r#""review":{"base":"fixture-base"}"#;
const STYLE: &str = ".a { color: red }";
const MISSING_IMPORT: &str = "[mokly/build-invalid] could not resolve CSS @import in ui/a.css: ./gone.css; use an existing stylesheet inside repoRoot";

/// The line of a root module whose path cannot form a route.
fn root_route(module: &str) -> String {
    format!(
        "[mokly/build-invalid] cannot deliver imported CSS for {module}: the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)"
    )
}

fn screen(stylesheet: &str) -> String {
    format!(
        "import {{ defineScreen }} from '@mokly/mokly'; import '{stylesheet}'; export default defineScreen({{ title: 'Home', description: '', props: {{}}, render: () => <h1>Home</h1> }});"
    )
}

/// A repository whose base commit has `files`.
fn repository(files: &[(&str, &str)]) -> TempDir {
    let root = base(files);
    let modules = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../node_modules");
    link_directory(&modules, &root.path().join("node_modules"));
    root
}

/// Build in the plain mode, and return the exit code, the output, and the errors.
fn build(root: &Path, extra: &[&str]) -> (Option<i32>, String, String) {
    let arguments = [&["build", "--sidecars", "1"], extra].concat();
    let output = run_configured(root, &arguments, None, &[], "plain");
    (
        output.status.code(),
        String::from_utf8(output.stdout).unwrap(),
        String::from_utf8(output.stderr).unwrap(),
    )
}

#[test]
fn a_module_stylesheet_failure_prints_its_text_and_makes_a_base_unavailable() {
    let good = screen("../ui/a.css");
    let route = root_route("specs/my cards/home.mockup.tsx");
    for (module, source, css, expected) in [
        (
            "specs/my cards/home.mockup.tsx",
            &screen("../../ui/a.css"),
            STYLE,
            route.as_str(),
        ),
        (
            "specs/home.mockup.tsx",
            &good,
            "@import './gone.css';",
            MISSING_IMPORT,
        ),
    ] {
        let root = repository(&[(module, source), ("ui/a.css", css)]);
        let (code, _, errors) = build(root.path(), &["--no-changes"]);
        assert_eq!(code, Some(1), "{errors}");
        assert_eq!(errors, format!("{expected}\n"));

        git(root.path(), &["rm", "-qr", "specs"]);
        write(root.path(), "specs/home.mockup.tsx", &good);
        write(root.path(), "ui/a.css", STYLE);
        let (code, output, errors) = build(root.path(), &[]);
        assert_eq!(code, Some(0), "{errors}");
        let outcome = "Changes unavailable · base validation failed";
        assert!(output.contains(outcome), "{output}");
        assert!(errors.contains(expected), "{errors}");
        assert!(!errors.contains("[mokly-"), "{errors}");
    }
}

/// Vite delivers a configured stylesheet as a root, and only the graph step prepares it.
#[test]
fn a_configured_stylesheet_failure_of_the_graph_step_prints_its_text() {
    let config = |stylesheet: &str| {
        format!(
            r#"{{"compiler":"vite",{REVIEW},"stylesheets":[{{"match":"**","stylesheets":["{stylesheet}"]}}]}}"#
        )
    };
    let expected = root_route("my app/s.css");
    let root = repository(&[
        ("specs/home.mockup.tsx", &screen("../ui/a.css")),
        ("ui/a.css", STYLE),
        ("my app/s.css", STYLE),
        ("app/s.css", STYLE),
        ("mokly.config.json", &config("my app/s.css")),
    ]);
    let (code, _, errors) = build(root.path(), &["--no-changes"]);
    assert_eq!(code, Some(1), "{errors}");
    assert_eq!(errors, format!("{expected}\n"));

    write(root.path(), "mokly.config.json", &config("app/s.css"));
    let (code, output, errors) = build(root.path(), &[]);
    assert_eq!(code, Some(0), "{errors}");
    let outcome = "Changes unavailable · base validation failed";
    assert!(output.contains(outcome), "{output}");
    assert!(errors.contains(&expected), "{errors}");
}
