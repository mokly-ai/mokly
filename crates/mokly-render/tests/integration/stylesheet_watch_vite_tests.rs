//! A Vite stylesheet follows the lookups of its own imports, and no lookup of the JavaScript.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_graph::types::RenderGeneration;

use super::stylesheet_watch_alias_tests::generation;
use super::support::Consumer;

const STYLESHEET: &str = "styles/theme.css";

/// A module package in one installation, and a stylesheet package in another.
fn consumer() -> Consumer {
    let mut consumer = Consumer::single();
    consumer.runtime = Arc::new((*consumer.runtime).clone().with_stylesheet_watching());
    consumer.write(
        "app/mokly.config.json",
        r#"{
          "repoRoot":"..",
          "compiler":"vite",
          "roots":[{"dir":"specs"}],
          "moduleResolution":{"packageRoots":["../installed"]},
          "stylesheets":[{"match":"**","stylesheets":["../styles/theme.css"]}]
        }"#,
    );
    consumer.write("app/vite.config.mjs", "export default {};");
    consumer.write(
        "app/specs/home.mockup.ts",
        "import { definePage } from '@mokly/mokly';\nimport value from 'module-only';\n\
         export const home = definePage({ title: 'Home', description: '', \
         render: () => `<html><head></head><body>${value}</body></html>` });",
    );
    consumer.write("installed/package.json", "{}");
    consumer.write(
        "installed/node_modules/module-only/package.json",
        r#"{"name":"module-only","type":"module","exports":"./index.js"}"#,
    );
    consumer.write(
        "installed/node_modules/module-only/index.js",
        "export default 'module';",
    );
    consumer.write(
        "styles/node_modules/palette/package.json",
        r#"{"name":"palette","exports":{"./theme":"./teal.css"}}"#,
    );
    for color in ["teal", "maroon"] {
        consumer.write(
            &format!("styles/node_modules/palette/{color}.css"),
            &format!(".palette {{ color: {color} }}"),
        );
    }
    consumer.write(STYLESHEET, "@import 'palette/theme';");
    consumer
}

fn css(generation: &dyn RenderGeneration) -> String {
    let bytes = generation.resource("styles/styles/theme.css").unwrap();
    String::from_utf8(bytes.unwrap().to_vec()).unwrap()
}

#[test]
fn a_new_file_in_a_lookup_directory_compiles_the_stylesheet_again() {
    let consumer = consumer();
    let first = generation(&consumer, &["no-record"]);
    assert!(css(first.as_ref()).contains("teal"));
    let resolution = first.stylesheet_resolution();
    assert_eq!(
        resolution.directories.get("styles/palette"),
        Some(&BTreeSet::new()),
        "{:?}",
        resolution.directories
    );
    assert!(
        !resolution
            .directories
            .keys()
            .any(|path| path.contains(".mokly-roots")),
        "{:?}",
        resolution.directories
    );
    assert!(!resolution.directories.contains_key("styles"));

    consumer.write("styles/notes.txt", "unrelated");
    let kept = generation(&consumer, &[]);
    assert_eq!(kept.stylesheet_resolution(), resolution);

    consumer.write("styles/palette/theme.css", ".local { color: navy }");
    let local = generation(&consumer, &["stamp-mismatch"]);
    assert!(css(local.as_ref()).contains(".local"));
}

#[test]
fn only_the_manifests_of_its_own_packages_compile_a_stylesheet_again() {
    let consumer = consumer();
    let first = generation(&consumer, &["no-record"]);
    let module = "installed/node_modules/module-only/package.json";
    let own = "styles/node_modules/palette/package.json";
    let files = first.stylesheet_resolution().files;
    assert!(files.contains(own), "{files:?}");
    assert!(!files.contains(module), "{files:?}");

    consumer.write(
        module,
        r#"{"name":"module-only","type":"module","version":"2.0.0","exports":"./index.js"}"#,
    );
    generation(&consumer, &[]);

    consumer.replace(own, "teal", "maroon");
    let moved = generation(&consumer, &["stamp-mismatch"]);
    assert!(css(moved.as_ref()).contains("maroon"));
}

/// Only a directory there gives a Storybook setup, so a write of the file changes nothing.
#[cfg(unix)]
#[test]
fn a_file_behind_the_link_of_a_storybook_folder_is_no_watch_input() {
    let consumer = consumer();
    consumer.write("app/notes", "a file");
    let link = consumer.repository().join("app/.storybook");
    std::os::unix::fs::symlink("notes", link).unwrap();
    let generation = generation(&consumer, &["no-record"]);
    let javascript = &generation.catalogue().javascript.generation;
    let bundle = &javascript.as_ref().unwrap().resolution_files;
    let stylesheet = generation.stylesheet_resolution().files;
    for (name, files) in [("bundle", bundle), ("stylesheet", &stylesheet)] {
        assert!(files.contains("app/.storybook"), "{name}: {files:?}");
        assert!(!files.contains("app/notes"), "{name}: {files:?}");
    }
}
