//! The ordered sink receives only views that the current pass compares.

use std::mem;
use std::sync::{Arc, Mutex};

use mokly_model::axes::ColorScheme;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_pipeline::view_sink::ViewSinkMock;
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_types::ViewKey;
use crate::comparison_views;
use crate::reuse_budget::Resident;
use crate::reuse_collection::Collection;

use super::support::{Fixture, engine};

#[test]
fn sink_receives_both_documents_in_stream_order_and_skips_reused_views() {
    let base = Fixture::default();
    let mut head = base.clone();
    head.html.insert("one".into(), "<p>current one</p>".into());
    let before = base.generation(false, true);
    let after = head.generation(true, true);
    after.render_all().unwrap();
    let engine = engine();
    let plan = engine.plan_comparison([&before, &after]).unwrap();
    let resident = Resident::new(1024 * 1024);
    let mut reuse = Collection::new(resident.clone(), None, Some([0; 32]));
    let views = Arc::new(Mutex::new(Vec::new()));
    let received = views.clone();
    let sink = Unimock::new(
        ViewSinkMock::view
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, key, before, after| {
                assert_eq!(
                    key,
                    ViewKey {
                        viewport: None,
                        color_scheme: ColorScheme::Light
                    }
                );
                let (before_route, before) = before.unwrap();
                let (after_route, after) = after.unwrap();
                assert_eq!(before_route, after_route);
                assert!(before.document.is_some() && after.document.is_some());
                received.lock().unwrap().push((
                    after_route.to_owned(),
                    String::from_utf8(before.bytes.clone()).unwrap(),
                    String::from_utf8(after.bytes.clone()).unwrap(),
                ));
                Ok(())
            }))
            .at_least_times(0),
    );
    let _ = comparison_views::collect(
        &plan.pairing,
        [before.clone(), after.clone()],
        &plan.paths,
        plan.memo.as_ref(),
        plan.plans.each_ref(),
        Some(&mut reuse),
        (UncapturedPreparation::Ordered, Some(&sink)),
    )
    .unwrap();
    let observed = mem::take(&mut *views.lock().unwrap());
    assert_eq!(
        observed
            .iter()
            .map(|(route, before, after)| (route.as_str(), before.as_str(), after.as_str()))
            .collect::<Vec<_>>(),
        [
            ("one/index.html", "<p>one</p>", "<p>current one</p>"),
            ("two/index.html", "<p>two</p>", "<p>two</p>"),
        ]
    );
    assert_eq!(reuse.work.compared, 2);
    let previous = Arc::new(reuse.candidate.unwrap());

    head.html.insert("two".into(), "<p>current two</p>".into());
    let after = head.generation(true, true);
    after.render_all().unwrap();
    let plan = engine.plan_comparison([&before, &after]).unwrap();
    let mut reuse = Collection::new(resident, Some(previous), Some([0; 32]));
    let _ = comparison_views::collect(
        &plan.pairing,
        [before.clone(), after.clone()],
        &plan.paths,
        plan.memo.as_ref(),
        plan.plans.each_ref(),
        Some(&mut reuse),
        (UncapturedPreparation::Ordered, Some(&sink)),
    )
    .unwrap();
    assert_eq!((reuse.work.reused, reuse.work.compared), (1, 1));
    assert_eq!(
        *views.lock().unwrap(),
        [(
            "two/index.html".into(),
            "<p>two</p>".into(),
            "<p>current two</p>".into()
        )]
    );
}
