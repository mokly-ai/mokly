//! The folders that a plugin reported before a failure, with the admission of a good result.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Arc;

use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_css::types::CssProcessor;
use mokly_sidecar::error::Error;
use mokly_sidecar::failed_lookups::PostcssRepairs;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::postcss_failure::PostcssFailure;
use mokly_sidecar::results::{Css, Dependency, DependencyKind};
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::PostCss;
use super::postcss_support::{css, processor};
use crate::postcss_folders::Report;

fn folder(path: &str, glob: Option<&str>) -> Dependency {
    Dependency {
        kind: DependencyKind::Directory,
        path: path.into(),
        source: None,
        plugin: Some("rules".into()),
        glob: glob.map(Into::into),
    }
}

fn watch(path: &str, glob: &str) -> DirectoryDependency {
    DirectoryDependency {
        path: path.into(),
        glob: glob.into(),
        origin: PluginInput {
            plugin: "rules".into(),
            stylesheet: "app/view.css".into(),
            import: None,
        },
    }
}

/// `/repo/linked` leads to `/repo/rules`, and `/repo/away` out of the checkout.
fn tree() -> Unimock {
    Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let real = match path.strip_prefix("/repo").unwrap().to_str().unwrap() {
                    "rules" | "linked" => "/repo/rules",
                    "away" => "/other/rules",
                    "file.txt" => "/repo/file.txt",
                    "node_modules/theme" => "/repo/node_modules/theme",
                    _ => return Ok(None),
                };
                Ok(Some(Node {
                    identity: real.into(),
                    lexical_kind: FileKind::Directory,
                    kind: if real.ends_with(".txt") {
                        FileKind::File
                    } else {
                        FileKind::Directory
                    },
                }))
            }),
    )
    .no_verify_in_drop()
}

#[test]
fn only_a_folder_that_a_good_result_can_have_is_watched() {
    let report = Report {
        root: Path::new("/repo"),
        physical_root: Path::new("/real"),
        stylesheet: "app/view.css",
    };
    let watches = |dependency| report.folders(&tree(), &[dependency]);
    assert_eq!(
        watches(folder("/real/rules", Some("*.txt"))),
        [watch("rules", "*.txt"), watch("rules", "*.txt")]
    );
    assert_eq!(
        watches(folder("../linked", None)),
        [watch("linked", "**/*"), watch("rules", "**/*")]
    );
    for path in [
        "/real/away",
        "/real/file.txt",
        "/real/node_modules/theme",
        "/real/absent",
        "/elsewhere/rules",
    ] {
        assert_eq!(watches(folder(path, None)), [], "{path}");
    }
    assert_eq!(watches(folder("/real/rules", Some("{"))), []);
    let file = Dependency {
        kind: DependencyKind::File,
        ..folder("/real/rules", None)
    };
    assert_eq!(watches(file), []);
}

fn shared(pool: Unimock, limit: usize) -> Arc<PostCss> {
    let shared = processor(Arc::new(pool), Arc::new(Unimock::new(())));
    shared.cache.lock().unwrap().limit = limit;
    Arc::new(PostCss {
        inventory_tree: Arc::new(tree()),
        ..shared
    })
}

/// The second root of a failed input gets the failure without a request.
#[test]
fn each_root_of_a_failed_input_gets_its_reported_folders() {
    let shared = shared(
        Unimock::new((
            PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
                Err(Error::Postcss {
                    source: PostcssFailure::Plugins,
                    repairs: Box::new(PostcssRepairs {
                        folders: vec![folder("/repo/linked", Some("*.txt"))],
                        ..PostcssRepairs::default()
                    }),
                })
            }),
            PoolMock::release_context
                .each_call(matching!("context"))
                .returns(()),
        )),
        usize::MAX,
    );
    for _ in 0..2 {
        let root = shared.for_root(
            "postcss.mjs",
            shared.tree.clone(),
            Arc::new(Unimock::new(())),
        );
        root.process("app/view.css", ".a {}", &Default::default())
            .unwrap_err();
        assert_eq!(
            root.folders(),
            BTreeSet::from([watch("linked", "*.txt"), watch("rules", "*.txt")])
        );
    }
}

/// The inventory rejects the absent file of the second report after the plugins succeeded. The
/// limits keep the result, only its evidence, and neither of the two.
#[test]
fn a_good_result_that_a_later_step_rejects_gives_its_reported_folders() {
    for (limit, cached) in [(usize::MAX, 1), (4096, 0), (1, 0)] {
        let pool = Unimock::new((
            PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
                let MethodResult::Css(css) = css(vec!["/repo/postcss.mjs".into()]) else {
                    unreachable!("the fixture gives CSS");
                };
                let gone = Dependency {
                    kind: DependencyKind::File,
                    ..folder("/repo/gone.txt", None)
                };
                Ok(MethodResult::Css(Css {
                    text: "a".repeat(8192),
                    dependencies: vec![folder("/repo/rules", None), gone],
                    ..css
                }))
            }),
            PoolMock::release_context
                .each_call(matching!("context"))
                .returns(()),
        ));
        let shared = shared(pool, limit);
        let root = shared.for_root(
            "postcss.mjs",
            shared.tree.clone(),
            Arc::new(Unimock::new(())),
        );
        root.process("app/view.css", ".a {}", &Default::default())
            .unwrap_err();
        let kept = shared.cache.lock().unwrap().records.len();
        assert_eq!(kept, cached, "{limit}");
        assert_eq!(
            root.folders(),
            BTreeSet::from([watch("rules", "**/*")]),
            "{limit}"
        );
        assert_eq!(
            root.lookups().0,
            BTreeSet::from(["gone.txt", "postcss.mjs", "rules"].map(String::from)),
            "{limit}"
        );
    }
}
