//! A move proves the files that a renderer declares, also when no page links them.

use std::sync::Arc;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use mokly_compare::moves::Detector;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::cache::{MemoryCache, RenderCache};
use mokly_graph::types::{RenderGeneration, RenderGraph};
use mokly_graph::workers::{RenderWorkers, ThreadWorkers};
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::review::EntryChangeReason;
use mokly_source_interface::tree::SourceTree;

use super::engine_support::{Fixture, entry, prepared_graph, runner};
use super::moved_screen::{assert_no_move, assert_pure_move, base};

/// Declares the public index page as a file of each document.
struct IndexSeed(Arc<dyn Composer>);

impl Composer for IndexSeed {
    fn compose(&self, request: &ComposeRequest<'_>) -> mokly_html::error::Result<Composed> {
        let mut composed = self.0.compose(request)?;
        composed.resources.push("index.html".into());
        Ok(composed)
    }
}

fn compare(fixture: &Fixture) -> ComparisonResult {
    let cache: Arc<dyn RenderCache> = Arc::new(MemoryCache::new(4 * 1024 * 1024, 0));
    let workers: Arc<dyn RenderWorkers> = Arc::new(ThreadWorkers::new(1).unwrap());
    let generation = |tree: Arc<dyn SourceTree>| -> Arc<dyn RenderGeneration> {
        let (mut graph, config, catalogue) = prepared_graph(
            fixture.directory.path(),
            tree,
            cache.clone(),
            workers.clone(),
        )
        .unwrap();
        graph.composer = Arc::new(IndexSeed(graph.composer.clone()));
        graph.prepare(config, catalogue, None).unwrap()
    };
    let before = generation(fixture.base_tree(runner(), 48 * 1024 * 1024));
    let after = generation(Arc::new(WorkingTree));
    let engine = Engine {
        moves: Arc::new(Detector),
        css: Arc::new(MemoryParsedCss::new(1024 * 1024)),
    };
    let capture = engine.capture_base(before).unwrap();
    engine
        .compare_prepared(
            &ComparisonRequest {
                base_ref: "fixture-base".into(),
                base_commit: fixture.commit.to_string(),
                catalogue_identity: "a".repeat(64),
            },
            capture,
            after,
        )
        .unwrap()
}

#[test]
fn a_seeded_page_that_loads_another_image_ends_the_move() {
    for page in ["<p>Text</p>", r#"<img src="../../kept.svg">"#] {
        for declaration in ["", "movedFrom: old\n"] {
            for image in ["one", "two"] {
                let case = format!("{page} {declaration}{image}");
                let fixture = base(
                    &[
                        ("index.html", r#"<img src="image.svg">"#),
                        ("image.svg", "one"),
                        ("kept.svg", "kept"),
                    ],
                    page,
                );
                fixture.edit(
                    "specs/new.screen.html",
                    &format!("---\ntitle: Screen\n{declaration}---\n{page}"),
                );
                fixture.edit("image.svg", image);
                let result = compare(&fixture);
                if image == "one" {
                    assert_pure_move(&result, &case);
                } else if declaration.is_empty() {
                    assert_no_move(&result, &case);
                } else {
                    let path = "static/image.svg".into();
                    assert_eq!(
                        entry(&result, "new").reasons,
                        [EntryChangeReason::Dependency { path }],
                        "{case}"
                    );
                }
            }
        }
    }
}
