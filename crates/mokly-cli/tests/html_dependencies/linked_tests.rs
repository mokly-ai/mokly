//! A catalogue in a subfolder builds with the ignored stylesheets of linked workspace packages.

use std::fs;

use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::review_affected::ReviewSide;
use mokly_model::{namespace, routes};
use tempfile::TempDir;

use crate::links::link_directory;

use super::{build, git, write};

/// A catalogue in `app` whose stylesheet imports a built stylesheet of `@acme/ui`.
fn workspace(links: &[(&str, &str)]) -> TempDir {
    let fixture = TempDir::new().unwrap();
    let root = fixture.path();
    write(root, ".gitignore", "node_modules/\nesm/\n.context/\n");
    write(
        root,
        "app/mokly.config.json",
        r#"{"repoRoot":"..","stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
    );
    write(root, "app/style.css", "@import '@acme/ui/skin.css';");
    write(
        root,
        "app/specs/home.screen.html",
        "---\ntitle: Home\n---\n<p class=\"card\">Home</p>",
    );
    for (package, link) in links {
        write(
            root,
            &format!("{package}/package.json"),
            r#"{"name":"@acme/ui","exports":{"./skin.css":"./esm/skin.css"}}"#,
        );
        write(
            root,
            &format!("{package}/esm/skin.css"),
            &format!(".card {{ --from: \"{package}\"; background: url(card.svg) }}"),
        );
        write(root, &format!("{package}/esm/card.svg"), "<svg/>");
        fs::create_dir_all(root.join(link).parent().unwrap()).unwrap();
        link_directory(&root.join(package), &root.join(link));
    }
    git(root, &["init", "-q"]);
    git(root, &["add", "-A"]);
    git(root, &["commit", "-qm", "base"]);
    git(root, &["branch", "fixture-base"]);
    fixture
}

#[test]
fn a_build_reads_the_ignored_stylesheet_of_the_nearest_workspace_link() {
    let nested = ("packages/ui", "app/node_modules/@acme/ui");
    for (links, expected) in [
        (&[nested][..], "packages/ui"),
        (&[("packages/ui", "node_modules/@acme/ui")], "packages/ui"),
        (
            &[nested, ("packages/old", "node_modules/@acme/ui")],
            "packages/ui",
        ),
    ] {
        let fixture = workspace(links);
        let result = build(&fixture.path().join("app"), false);
        let stderr = String::from_utf8_lossy(&result.stderr);
        assert!(result.status.success(), "{links:?}: {stderr}");
        let site = fixture.path().join("app/.context/site");
        let style = site.join("static/mokly-generated/styles/app/style.css");
        let css = fs::read_to_string(style).unwrap();
        assert!(css.contains(expected), "{links:?}: {css}");
    }
}

#[test]
fn changes_reads_the_committed_stylesheet_of_a_nested_workspace_link() {
    let fixture = workspace(&[("packages/ui", "app/node_modules/@acme/ui")]);
    let root = fixture.path();
    git(root, &["add", "-f", "packages/ui/esm"]);
    git(root, &["commit", "-qm", "built files"]);
    git(root, &["branch", "-f", "fixture-base"]);
    write(
        root,
        "packages/ui/esm/skin.css",
        ".card { --from: working }",
    );

    let result = build(&root.join("app"), false);
    let stderr = String::from_utf8_lossy(&result.stderr);
    assert!(result.status.success(), "{stderr}");
    let site = root.join("app/.context/site");
    let index = fs::read(site.join(namespace::viewer("index.json"))).unwrap();
    let index: CatalogueReadModel = serde_json::from_slice(&index).unwrap();
    assert_eq!(index.changes_status, ChangesStatus::Ready, "{stderr}");
    let style = format!("{}/styles/app/style.css", namespace::GENERATED_DIRECTORY);
    let before = routes::comparison_snapshot(ReviewSide::Before, &style);
    let before = site.join(index.comparison_url.0.unwrap()).join(before);
    for (path, expected) in [
        (before, "packages/ui"),
        (site.join("static").join(&style), "working"),
    ] {
        let css = fs::read_to_string(path).unwrap();
        assert!(css.contains(expected), "{expected}: {css}");
    }
}
