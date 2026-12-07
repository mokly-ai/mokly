//! An early base embed read cannot supply the published target document.

use std::cell::RefCell;
use std::sync::{Arc, Mutex};

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_compare::build_comparison::PassSink;
use mokly_compare::comparison_types::{ViewKey, ViewSink};
use mokly_compare::error::Result;
use mokly_compare::move_types::{MoveDetector, MoveEvidence, Pairing};
use mokly_compare::moves::Detector;
use mokly_graph::cache::Artifact;
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::ThreadWorkers;
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_html::parse;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;

use super::engine_support::Fixture;
use super::support::{Progress, SharedSlots, prepare_with_workers, run_with_move_detector};
use super::{AFTER, BEFORE};

const TARGET: &str = "z-target";
const HEAD_TEXT: &str = "<p>Working target</p>";
const BASE_TEXT: &str = "<p>Historical target</p>";

struct TargetLast;

impl MoveDetector for TargetLast {
    fn pair(
        &self,
        before: &CatalogueModel,
        after: &CatalogueModel,
        evidence: &dyn MoveEvidence,
    ) -> Result<Pairing> {
        let mut pairs = Detector.pair(before, after, evidence)?;
        pairs.entries.sort_by_key(|pair| {
            pair.after
                .is_some_and(|index| after.entries[index].metadata.path == TARGET)
        });
        Ok(pairs)
    }
}

struct SideComposer {
    composer: Arc<dyn Composer>,
    side: ReviewSide,
    target_renders: Arc<Mutex<Vec<ReviewSide>>>,
}

impl Composer for SideComposer {
    fn compose(&self, request: &ComposeRequest<'_>) -> mokly_html::error::Result<Composed> {
        let mut document = self.composer.compose(request)?;
        if request.entry.metadata.path == TARGET {
            self.target_renders.lock().unwrap().push(self.side);
            let html = match self.side {
                ReviewSide::Before => BASE_TEXT,
                ReviewSide::After => HEAD_TEXT,
            };
            document.tree = parse::html(DeliveredHtml::document(html));
        }
        Ok(document)
    }
}

#[derive(Default)]
struct HeadPages(RefCell<Vec<(String, String)>>);

impl ViewSink for HeadPages {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        if let Some((route, artifact)) = after {
            self.0.borrow_mut().push((
                route.into(),
                String::from_utf8(artifact.bytes.clone()).unwrap(),
            ));
        }
        Ok(())
    }
}

impl PassSink for HeadPages {
    fn discard_comparison(&self) -> Result<()> {
        Ok(())
    }
}

#[test]
fn a_base_embed_beyond_the_window_cannot_seed_the_current_page() {
    let target = routes::document(TARGET, ColorScheme::Light);
    let embed = format!(r#"<iframe src="../{target}"></iframe>"#);
    let early = BEFORE.replace("<p>Before</p>", &embed);
    let fixture = Fixture::new(&[
        ("specs/a-embed.page.html", early.as_str()),
        ("specs/z-target.page.html", BEFORE),
    ]);
    fixture.edit("specs/a-embed.page.html", AFTER);
    // Fill the window with head-only pages so only the embed needs a base permit.
    for index in 0..8 {
        fixture.edit(&format!("specs/view-{index}.page.html"), BEFORE);
    }

    let target_renders = Arc::new(Mutex::new(Vec::new()));
    let workers = Arc::new(SharedSlots(ThreadWorkers::new(1).unwrap()));
    let sides = prepare_with_workers(&fixture, workers, 4 * 1024 * 1024, |side, composer| {
        Arc::new(SideComposer {
            composer,
            side,
            target_renders: target_renders.clone(),
        })
    });
    assert_eq!(sides[0].plans()[&target].key, sides[1].plans()[&target].key);

    let sink = HeadPages::default();
    let pass = run_with_move_detector(
        &fixture,
        &sides,
        &sink,
        &Progress::default(),
        Arc::new(TargetLast),
    )
    .unwrap();
    pass.comparison.unwrap();
    assert_eq!(pass.head.documents, 10);
    assert_eq!(
        target_renders.lock().unwrap().first(),
        Some(&ReviewSide::Before)
    );
    let pages = sink.0.into_inner();
    let (route, html) = pages.last().unwrap();
    assert_eq!(route, &target);
    assert!(html.contains(HEAD_TEXT), "{html}");
    assert_eq!(
        *target_renders.lock().unwrap(),
        [ReviewSide::Before, ReviewSide::After]
    );
}
