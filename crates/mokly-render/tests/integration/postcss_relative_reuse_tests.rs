//! A module candidate that appears ends the reuse of CSS from a relative require.

use std::sync::Arc;

use mokly_sidecar::methods::BundleCapture;

use super::base_stylesheet_support::generation;
use super::parallel_cases;
use super::postcss_config_reuse_tests::{catalogue, css, runtime};
use super::stylesheet_reuse_tests::requests;
use super::support::Consumer;

const RED: &str = "p {\n  color: red;\n}\n";
const TAN: &str = "p {\n  color: tan;\n}\n";

/// A PostCSS module whose computed require loads a TypeScript source with a TypeScript
/// neighbor. `after` runs when both are loaded.
fn themed(after: &str) -> Consumer {
    let consumer = catalogue();
    consumer.write("main.css", "p { color: THEME }\n");
    consumer.write(
        "postcss.mjs",
        &format!(
            "import fs from 'node:fs';\n\
             const {{ color }} = require(['.', 'theme'].join('/'));\n{after}\n\
             export default {{ plugins: [{{ postcssPlugin: 'theme', Declaration(d) {{\n\
             if (d.value === 'THEME') d.value = color;\n}} }}] }};\n"
        ),
    );
    consumer.write("theme/index.ts", "export { color } from './label';\n");
    consumer.write("theme/label.ts", "export const color: string = 'red';\n");
    consumer
}

#[test]
fn a_candidate_before_a_relative_typescript_source_ends_css_reuse() {
    let cases = [
        (
            "theme/label.tsx",
            "export const color = 'tan';\n",
            (TAN, 2, true),
        ),
        ("theme/label.js", "exports.color = 'tan';\n", (TAN, 2, true)),
        (
            "theme/label/index.ts",
            "export const color = 'tan';\n",
            (RED, 1, false),
        ),
    ];
    let outcomes = parallel_cases::run(
        &cases,
        |(candidate, ..)| format!("relative candidate {candidate}"),
        |&(candidate, source, expected)| {
            let consumer = themed("");
            let mut serving = runtime(&consumer);
            let first = generation(&serving, &consumer).0;
            assert_eq!(css(&first), RED, "{candidate}");
            let watched = first.stylesheet_resolution_files().contains(candidate);
            Arc::make_mut(&mut serving).bundle_capture = BundleCapture::ServeEdit;
            let unchanged = generation(&serving, &consumer).0;
            assert_eq!(css(&unchanged), RED, "{candidate}");
            assert_eq!(requests(&consumer).len(), 1, "{candidate}");

            consumer.write(candidate, source);
            let edited = css(&generation(&serving, &consumer).0);
            let count = requests(&consumer).len();
            (candidate, edited, count, watched, expected)
        },
    );
    for (candidate, edited, count, watched, expected) in outcomes {
        assert_eq!((edited.as_str(), count, watched), expected, "{candidate}");
    }
}

#[test]
fn a_candidate_that_appears_after_the_lookup_is_not_hidden() {
    let consumer = themed(
        "fs.writeFileSync(new URL('./theme/label.tsx', import.meta.url), \
         \"export const color = 'tan';\");",
    );
    let serving = runtime(&consumer);
    assert_eq!(css(&generation(&serving, &consumer).0), RED);
    assert_eq!(css(&generation(&serving, &consumer).0), TAN);
    assert_eq!(requests(&consumer).len(), 2);
}

#[cfg(unix)]
#[test]
fn a_candidate_that_appears_as_a_link_ends_css_reuse() {
    let consumer = themed("");
    consumer.write("shared/tan.tsx", "export const color = 'tan';\n");
    let serving = runtime(&consumer);
    assert_eq!(css(&generation(&serving, &consumer).0), RED);
    std::os::unix::fs::symlink("../shared/tan.tsx", consumer.root().join("theme/label.tsx"))
        .unwrap();
    assert_eq!(css(&generation(&serving, &consumer).0), TAN);
}
