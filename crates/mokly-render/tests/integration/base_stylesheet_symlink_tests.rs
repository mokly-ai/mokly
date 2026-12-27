//! Symbolic links in the import paths of a historical stylesheet.

use std::sync::Arc;

use mokly_css::error::CssError;
use mokly_graph::error::{GraphError, Result};
use mokly_graph::types::RenderGeneration;

use super::base_stylesheet_support::{CSS, Fixture, generation, try_generation};
use super::support::{link_directory, unlink_directory};

fn import_failure(result: Result<Arc<dyn RenderGeneration>>) -> Option<(String, String)> {
    let Err(GraphError::Attempt {
        mut failures,
        warnings,
    }) = result
    else {
        return None;
    };
    if !warnings.is_empty() || failures.len() != 1 {
        return None;
    }
    match failures.pop() {
        Some(GraphError::Css {
            source:
                CssError::Import {
                    stylesheet,
                    specifier,
                    ..
                },
        }) => Some((stylesheet, specifier)),
        _ => None,
    }
}

#[test]
fn a_historical_path_part_symlink_rejects_an_equal_byte_head_record() {
    let fixture = Fixture::with_setup(
        &[
            ("main.css", "@import './styles/link/tokens.css';\n"),
            ("styles/target/tokens.css", CSS),
        ],
        &|head| {
            link_directory(
                &head.root().join("styles/target"),
                &head.root().join("styles/link"),
            );
        },
    );
    let expected = Some(("main.css".into(), "styles/link/tokens.css".into()));
    let (working, _) = try_generation(&fixture.head.runtime, &fixture.head);
    assert_eq!(import_failure(working), expected);
    unlink_directory(&fixture.head.root().join("styles/link"));
    fixture.head.write("styles/link/tokens.css", CSS);
    let head = fixture.head.generation(fixture.head.prepare().unwrap());
    assert_eq!(
        head.resource("styles/main.css").unwrap().unwrap(),
        CSS.as_bytes()
    );
    let (isolated, isolated_misses) = try_generation(&fixture.base_runtime(false), &fixture.head);
    let (shared, shared_misses) = try_generation(&fixture.base_runtime(true), &fixture.head);
    let isolated_error = isolated.as_ref().err().map(|error| format!("{error:?}"));
    let shared_error = shared.as_ref().err().map(|error| format!("{error:?}"));
    assert_eq!(import_failure(isolated), expected, "{isolated_error:?}");
    assert_eq!(import_failure(shared), expected, "{shared_error:?}");
    assert_eq!(isolated_misses, ["no-record"]);
    assert_eq!(shared_misses, ["stamp-mismatch"]);
}

/// The import starts in `packages/ui`, and `packages/shared` is a committed link.
#[test]
fn a_linked_package_imports_through_a_committed_link_on_both_sides() {
    let fixture = Fixture::with_setup(
        &[
            ("main.css", "@import 'ui/entry.css';\n"),
            ("packages/ui/entry.css", "@import '../shared/x.css';\n"),
            ("libs/shared/x.css", CSS),
        ],
        &|head| {
            head.without_installation();
            head.write("node_modules/other/package.json", "{}");
            for (target, link) in [
                ("libs/shared", "packages/shared"),
                ("packages/ui", "node_modules/ui"),
                ("packages/shared", "node_modules/shared"),
            ] {
                link_directory(&head.root().join(target), &head.root().join(link));
            }
        },
    );
    let changed = CSS.replace("equal;", "changed;");
    fixture.head.write("libs/shared/x.css", &changed);
    let head = fixture.head.generation(fixture.head.prepare().unwrap());
    assert_eq!(
        head.resource("styles/main.css").unwrap().unwrap(),
        changed.as_bytes()
    );
    for shared in [false, true] {
        let (base, _) = generation(&fixture.base_runtime(shared), &fixture.head);
        assert_eq!(
            base.resource("styles/main.css").unwrap().unwrap(),
            CSS.as_bytes()
        );
    }
}

/// `packages/tokens` is a committed link to `libs/tokens`, and `node_modules/tokens` is another
/// package. The import names the first one, which no stylesheet can reach through the link.
#[test]
fn a_historical_import_never_takes_another_package_for_a_committed_link() {
    let fixture = Fixture::with_setup(
        &[
            ("main.css", "@import 'ui/entry.css';\n"),
            ("packages/ui/entry.css", "@import '../tokens/x.css';\n"),
            ("libs/tokens/x.css", CSS),
        ],
        &|head| {
            head.without_installation();
            head.write(
                "node_modules/tokens/x.css",
                &CSS.replace("equal;", "other;"),
            );
            for (target, link) in [
                ("libs/tokens", "packages/tokens"),
                ("packages/ui", "node_modules/ui"),
            ] {
                link_directory(&head.root().join(target), &head.root().join(link));
            }
        },
    );
    let expected = Some(("node_modules/ui/entry.css".into(), "../tokens/x.css".into()));
    let (working, _) = try_generation(&fixture.head.runtime, &fixture.head);
    assert_eq!(import_failure(working), expected);
    unlink_directory(&fixture.head.root().join("packages/tokens"));
    let changed = CSS.replace("equal;", "changed;");
    fixture.head.write("packages/tokens/x.css", &changed);
    let head = fixture.head.generation(fixture.head.prepare().unwrap());
    assert_eq!(
        head.resource("styles/main.css").unwrap().unwrap(),
        changed.as_bytes()
    );
    for base in [
        fixture.base_runtime(false),
        fixture.base_runtime(true),
        fixture.html_base_runtime(),
    ] {
        let (base, _) = try_generation(&base, &fixture.head);
        assert_eq!(import_failure(base), expected);
    }
}

/// `node_modules/ui` links to `packages/ui`, a committed link that the head replaces. The entry
/// file of the package is below another committed link.
#[test]
fn a_historical_package_keeps_the_target_of_its_committed_link() {
    let fixture = Fixture::with_setup(
        &[
            ("main.css", "@import 'ui';\n"),
            (
                "libs/ui/package.json",
                r#"{"name":"ui","main":"./styles/x.css"}"#,
            ),
            ("libs/styles/x.css", CSS),
        ],
        &|head| {
            head.without_installation();
            head.write("node_modules/other/package.json", "{}");
            for (target, link) in [
                ("libs/styles", "libs/ui/styles"),
                ("libs/ui", "packages/ui"),
                ("packages/ui", "node_modules/ui"),
            ] {
                let link = head.root().join(link);
                std::fs::create_dir_all(link.parent().unwrap()).unwrap();
                link_directory(&head.root().join(target), &link);
            }
        },
    );
    unlink_directory(&fixture.head.root().join("packages/ui"));
    let changed = CSS.replace("equal;", "changed;");
    fixture.head.write(
        "packages/ui/package.json",
        r#"{"name":"ui","main":"./x.css"}"#,
    );
    fixture.head.write("packages/ui/x.css", &changed);
    let head = fixture.head.generation(fixture.head.prepare().unwrap());
    assert_eq!(
        head.resource("styles/main.css").unwrap().unwrap(),
        changed.as_bytes()
    );
    for base in [
        fixture.base_runtime(false),
        fixture.base_runtime(true),
        fixture.html_base_runtime(),
    ] {
        let (base, _) = generation(&base, &fixture.head);
        assert_eq!(
            base.resource("styles/main.css").unwrap().unwrap(),
            CSS.as_bytes()
        );
    }
}
