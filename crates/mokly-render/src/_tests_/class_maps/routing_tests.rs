//! Base routing uses the ordered worker pass and preserves stylesheet failures.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_css::error::CssError;
use mokly_css::types::StylesheetBundlerMock;
use mokly_graph::workers::RenderWorkersMock;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_class_maps::{self, ClassMapPath};
use crate::error::RenderError;

use super::support::{compiled, maps, roots};

#[test]
fn base_class_maps_use_one_worker_pass_and_merge_in_root_order() {
    let calls = Arc::new(AtomicUsize::new(0));
    let recorded = calls.clone();
    let workers = Unimock::new(
        RenderWorkersMock::stylesheets
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, roots, worker| {
                recorded.fetch_add(1, Ordering::Relaxed);
                assert_eq!(
                    roots
                        .iter()
                        .map(|root| root.path.as_str())
                        .collect::<Vec<_>>(),
                    ["r0.css", "r1.css", "r2.css"]
                );
                let mut bundles = Vec::new();
                for root in roots.iter().rev() {
                    let bundle = worker.stylesheet(root)?;
                    assert!(bundle.css.is_empty());
                    assert!(bundle.route.is_empty());
                    assert!(bundle.inputs.is_empty());
                    assert!(bundle.resolution_files.is_empty());
                    assert!(bundle.resolution_roots.is_empty());
                    assert!(bundle.assets.is_empty());
                    assert!(bundle.css_module_named_exports.is_empty());
                    assert!(bundle.imported_by.is_empty());
                    assert!(bundle.repository_aliases.is_empty());
                    assert!(bundle.dependency_digests.is_empty());
                    assert!(bundle.plugin_inputs.is_empty());
                    assert!(bundle.directories.is_empty());
                    assert_eq!(bundle.read_evidence, Default::default());
                    bundles.push(bundle);
                }
                bundles.reverse();
                Ok(bundles)
            }))
            .at_least_times(0),
    );
    let compiler = Unimock::new(
        StylesheetBundlerMock::bundle
            .each_call(matching!(_))
            .answers(&|_, root| {
                let mut bundle = compiled(root).bundle;
                bundle.css_module_named_exports = bundle.css_modules.clone();
                Ok(bundle)
            })
            .at_least_times(0),
    );
    let result =
        bundle_class_maps::roots(&compiler, &roots(3), ClassMapPath::BaseWorkers(&workers))
            .unwrap();
    assert_eq!(calls.load(Ordering::Relaxed), 1);
    assert_eq!(result, maps("r2.css"));
}

#[test]
fn base_class_maps_keep_the_first_root_css_error_after_reverse_completion() {
    let workers = Unimock::new(
        RenderWorkersMock::stylesheets
            .each_call(matching!(_, _))
            .answers(&|_, roots, worker| {
                let mut outcomes: Vec<_> = roots
                    .iter()
                    .rev()
                    .map(|root| worker.stylesheet(root))
                    .collect();
                outcomes.reverse();
                outcomes.into_iter().collect()
            })
            .at_least_times(0),
    );
    let compiler = Unimock::new(
        StylesheetBundlerMock::bundle
            .each_call(matching!(_))
            .answers(&|_, root| {
                Err(CssError::RootRoute {
                    path: root.path.clone(),
                })
            })
            .at_least_times(0),
    );
    let error = bundle_class_maps::roots(&compiler, &roots(3), ClassMapPath::BaseWorkers(&workers))
        .unwrap_err();
    let RenderError::Css {
        source: CssError::RootRoute { path },
    } = error
    else {
        panic!("expected the original CSS error, got {error:?}");
    };
    assert_eq!(path, "r0.css");
}
