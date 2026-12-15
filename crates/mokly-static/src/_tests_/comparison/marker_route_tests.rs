//! Keep the marker on the detail view that names the before document's route.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_compare::projection_index;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::Viewport;
use mokly_model::catalogue::EntryContent;
use mokly_model::projection::{self, ViewKey};
use mokly_model::public_index::True;
use mokly_model::review::ReviewEntryAddress;
use mokly_model::routes;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_pass_files::BeforeFiles;
use crate::stage_support::{active, writer_without_files};

use super::marker_support::{LIGHT, classified, rendered_artifact, visual};
use super::support::{catalogue, comparison, plans};

#[test]
fn marker_follows_the_route_of_the_omitted_snapshot() {
    let mut prepared = catalogue("home");
    prepared.model.entries[0].content = EntryContent::Screen {
        visual: visual(),
        address: None,
        use_case_paths: vec![],
    };
    let viewports = [Viewport::Desktop, Viewport::Mobile];
    let keys = viewports.map(|viewport| ViewKey {
        path: "home".into(),
        viewport: Some(viewport),
        color_scheme: LIGHT,
        key: "c".repeat(64),
    });
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let index = projection::index(&prepared.model, &keys, &publication);
    let mut details = projection::pending_details(&prepared.model, &index, &keys);
    details.get_mut("home").unwrap().before = Some(ReviewEntryAddress {
        path: "home".into(),
        title: "Home".into(),
        props: None,
        supplied_slots: None,
    });

    let (_, mut plan) = plans("home", 0).pop_first().unwrap();
    plan.route = routes::view("home", Viewport::Desktop, LIGHT);
    plan.viewport = Some(Viewport::Mobile);
    let plans = BTreeMap::from([(plan.route.clone(), plan)]);
    let before = Unimock::new((
        RenderGenerationMock::catalogue
            .some_call(matching!())
            .returns(prepared),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans.clone()),
        RenderGenerationMock::resource_routes
            .some_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .some_call(matching!())
            .returns(BTreeSet::<String>::new()),
    ));
    let after = Unimock::new(
        RenderGenerationMock::plans
            .some_call(matching!())
            .returns(plans),
    );
    let views = [("home", Some(Viewport::Desktop), "<p>Equal</p>")];
    let mut comparison = comparison(Arc::new(before), Arc::new(after));
    comparison.entries = classified(&views, &views, &[]);
    let stage = writer_without_files(active());
    let mut before = BeforeFiles::new(&stage, comparison.before.clone()).unwrap();
    before
        .write(
            &routes::view("home", Viewport::Desktop, LIGHT),
            &rendered_artifact(views[0].2),
            true,
        )
        .unwrap();
    before
        .close(&comparison, &mut details, &BTreeMap::new())
        .unwrap();
    let markers: BTreeMap<_, _> = details["home"]
        .views
        .iter()
        .map(|view| (view.viewport, view.same_document.as_ref()))
        .collect();
    assert_eq!(
        markers,
        BTreeMap::from([(Viewport::Desktop, Some(&True)), (Viewport::Mobile, None)])
    );
}
