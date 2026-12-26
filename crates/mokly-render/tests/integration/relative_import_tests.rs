//! A stylesheet of a linked package starts its imports from its real folder.

use std::fs;
use std::sync::Arc;

use mokly_css::error::CssError;
use mokly_graph::error::GraphError;

use super::stylesheet_watch_alias_tests::{attempt, generation};
use super::support::{Consumer, link_directory};

/// An application in `app`, whose stylesheet imports the linked package `packages/ui`.
pub(super) fn consumer(entry: &str) -> Consumer {
    let mut consumer = Consumer::single();
    consumer.runtime = Arc::new((*consumer.runtime).clone().with_stylesheet_watching());
    consumer.without_installation();
    fs::remove_file(consumer.root().join("mokly.config.json")).unwrap();
    consumer.write(
        "app/mokly.config.json",
        r#"{
          "repoRoot":"..",
          "roots":[{"dir":"specs","files":["**/*.screen.html"]}],
          "stylesheets":[{"match":"**","stylesheets":["theme.css"]}]
        }"#,
    );
    consumer.write(
        "app/specs/home.screen.html",
        "---\ntitle: Linked package\n---\n<p>Linked package</p>\n",
    );
    consumer.write("app/theme.css", "@import 'ui/entry.css';");
    consumer.write("packages/ui/package.json", r#"{"name":"ui"}"#);
    consumer.write("packages/ui/entry.css", entry);
    consumer.write("app/node_modules/other/package.json", "{}");
    link_directory(
        &consumer.root().join("packages/ui"),
        &consumer.root().join("app/node_modules/ui"),
    );
    consumer
}

/// Check the start of the stylesheet, and give the stylesheet files that Serve watches.
fn watched(consumer: &Consumer, misses: &[&str], selected: &str) -> Vec<String> {
    let generation = generation(consumer, misses);
    let css = generation
        .resource("styles/app/theme.css")
        .unwrap()
        .unwrap();
    let css = String::from_utf8(css).unwrap();
    assert!(css.starts_with(selected), "{css}");
    generation
        .stylesheet_resolution()
        .files
        .into_iter()
        .collect()
}

#[test]
fn a_new_file_beside_the_real_folder_of_a_linked_package_rebuilds_the_stylesheet() {
    let consumer = consumer("@import '../base';");
    consumer.write("app/node_modules/base.css", ".installed { color: red }");
    consumer.write("packages/base/index.css", ".folder { color: green }");
    let files = watched(&consumer, &["no-record"], ".folder");
    assert!(files.contains(&"packages/base.css".into()), "{files:?}");

    consumer.write("packages/base.css", ".file { color: blue }");
    watched(&consumer, &["stamp-mismatch"], ".file");
}

/// The files of a dependency root have logical names. The first root is `app/node_modules`.
#[test]
fn an_import_that_leaves_a_dependency_root_starts_from_the_folder_of_the_root() {
    let consumer = consumer("@import '../../node_modules/shade/x.css';");
    for (file, text) in [
        ("node_modules/shade/x.css", ".outer { color: blue }"),
        ("app/node_modules/shade/x.css", ".inner { color: red }"),
        (
            "app/node_modules/other/entry.css",
            "@import '../../local.css';",
        ),
        ("app/local.css", ".app { color: blue }"),
        ("local.css", ".root { color: red }"),
    ] {
        consumer.write(file, text);
    }
    watched(&consumer, &["no-record"], ".outer");

    consumer.write("app/theme.css", "@import 'other/entry.css';");
    watched(&consumer, &["stamp-mismatch"], ".app");
}

/// Worktrees of a repository can share one installation outside of them.
#[test]
fn a_package_in_a_dependency_root_outside_the_repository_imports_its_own_file() {
    let outside = tempfile::tempdir().unwrap();
    let consumer = consumer("");
    fs::create_dir(outside.path().join("shade")).unwrap();
    for (file, text) in [
        ("package.json", r#"{"name":"shade"}"#),
        ("entry.css", "@import './x.css';"),
        ("x.css", ".outside { color: blue }"),
    ] {
        fs::write(outside.path().join("shade").join(file), text).unwrap();
    }
    fs::remove_dir_all(consumer.root().join("app/node_modules")).unwrap();
    link_directory(outside.path(), &consumer.root().join("app/node_modules"));
    consumer.write("node_modules/shade/x.css", ".repository { color: red }");
    consumer.write("app/theme.css", "@import 'shade/entry.css';");
    watched(&consumer, &["no-record"], ".outside");
}

/// Mokly names a dependency of a workspace package only by the real folder of the package.
#[test]
fn a_linked_package_imports_a_file_of_its_own_dependency() {
    let consumer = consumer("@import './styles/entry.css';");
    consumer.write(
        "packages/ui/styles/entry.css",
        "@import '../node_modules/deep/x.css';",
    );
    consumer.write(
        "packages/ui/node_modules/deep/x.css",
        ".deep { color: blue }",
    );
    watched(&consumer, &["no-record"], ".deep");
}

/// The store of pnpm holds the dependencies of each workspace package.
#[test]
fn a_linked_package_imports_its_own_dependency_from_a_store() {
    let consumer = consumer("@import 'shade/x.css';");
    let store = "app/node_modules/.pnpm/shade@1/node_modules/shade";
    consumer.write(&format!("{store}/x.css"), ".store { color: blue }");
    consumer.write("app/node_modules/shade/x.css", ".app { color: red }");
    fs::create_dir(consumer.root().join("packages/ui/node_modules")).unwrap();
    link_directory(
        &consumer.root().join(store),
        &consumer.root().join("packages/ui/node_modules/shade"),
    );
    watched(&consumer, &["no-record"], ".store");
}

#[test]
fn a_new_copy_above_the_real_folder_of_a_linked_package_rebuilds_the_stylesheet() {
    let consumer = consumer("@import 'shade/x.css';");
    consumer.write("app/node_modules/shade/x.css", ".app { color: red }");
    watched(&consumer, &["no-record"], ".app");

    for (folder, selected) in [
        ("node_modules", ".repository"),
        ("packages/node_modules", ".group"),
        ("packages/ui/node_modules", ".own"),
    ] {
        consumer.write(
            &format!("{folder}/shade/x.css"),
            &format!("{selected} {{ color: blue }}"),
        );
        watched(&consumer, &["stamp-mismatch"], selected);
    }
}

/// Only the real path reaches this link, and Mokly follows no link of a repository folder there.
#[test]
fn a_link_beside_the_real_folder_of_a_linked_package_gives_no_file() {
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("x.css"), ".outside { color: red }").unwrap();
    for inside in [false, true] {
        let consumer = consumer("@import '../beside/x.css';");
        consumer.write("shared/x.css", ".shared { color: red }");
        let target = if inside {
            consumer.root().join("shared")
        } else {
            outside.path().into()
        };
        link_directory(&target, &consumer.root().join("packages/beside"));
        let Err(GraphError::Attempt { failures, .. }) = attempt(&consumer) else {
            panic!("the link gives a file: {}", target.display());
        };
        assert!(
            matches!(
                failures.as_slice(),
                [GraphError::Css {
                    source: CssError::Import { .. }
                }]
            ),
            "{failures:?}"
        );
    }
}
