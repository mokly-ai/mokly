//! A stylesheet import of its own package names every manifest that can decide it.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use super::stylesheet_watch_alias_tests::generation;
use super::support::{Consumer, link_directory};

const OWN: &str = r#"{"name":"fixture-theme","exports":{"./x":"./own.css"}}"#;

fn consumer(theme: &str) -> Consumer {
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
        "---\ntitle: Own package\n---\n<p>Own package</p>\n",
    );
    consumer.write("app/theme.css", theme);
    consumer.write(
        "node_modules/fixture-theme/x.css",
        ".installed { color: red }",
    );
    consumer
}

/// Check the selected copy, and give the stylesheet files that Serve watches.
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
fn a_successful_build_watches_the_absent_manifest_above_a_real_stylesheet() {
    for (theme, folder) in [
        ("@import 'fixture-theme/x';", "app"),
        ("@import 'linked/entry.css';", "packages/web"),
    ] {
        let consumer = consumer(theme);
        consumer.write(
            "packages/web/styles/entry.css",
            "@import 'fixture-theme/x';",
        );
        link_directory(
            &consumer.root().join("packages/web/styles"),
            &consumer.root().join("node_modules/linked"),
        );
        let manifest = format!("{folder}/package.json");
        let files = watched(&consumer, &["no-record"], ".installed");
        assert!(files.contains(&manifest), "{files:?}");

        consumer.write(&format!("{folder}/own.css"), ".own { color: blue }");
        consumer.write(&manifest, OWN);
        watched(&consumer, &["stamp-mismatch"], ".own");
    }
}

#[test]
fn a_linked_dependency_root_uses_the_manifests_above_its_real_folder() {
    let consumer = consumer("@import 'shade/entry.css';");
    consumer.write("node_modules/shade/entry.css", "@import 'fixture-theme/x';");
    link_directory(
        &consumer.root().join("node_modules"),
        &consumer.root().join("app/node_modules"),
    );
    consumer.write("app/package.json", OWN);
    consumer.write("app/own.css", ".app { color: blue }");
    let files = watched(&consumer, &["no-record"], ".installed");
    assert!(files.contains(&"package.json".into()), "{files:?}");

    consumer.write("package.json", OWN);
    consumer.write("own.css", ".own { color: blue }");
    watched(&consumer, &["stamp-mismatch"], ".own");
}

#[test]
fn a_stylesheet_of_a_package_with_two_copies_imports_its_own_copy() {
    let consumer = consumer("@import 'shade/entry.css';");
    for (folder, css) in [
        ("app", ".app { color: blue }"),
        ("", ".root { color: red }"),
    ] {
        let copy = Path::new(folder).join("node_modules/shade");
        for (file, text) in [
            (
                "package.json",
                r#"{"name":"shade","exports":{"./*":"./*"}}"#,
            ),
            ("entry.css", "@import 'shade/x.css';"),
            ("x.css", css),
        ] {
            consumer.write(copy.join(file).to_str().unwrap(), text);
        }
    }
    let files = watched(&consumer, &["no-record"], ".app");
    assert!(
        files.contains(&"app/node_modules/shade/package.json".into()),
        "{files:?}"
    );
}
