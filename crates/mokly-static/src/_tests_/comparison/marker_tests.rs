//! Match before document bytes to current visual details in a static generation.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_compare::projection_index;
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::axes::Viewport;
use mokly_model::evidence::ViewEvidence;
use mokly_model::namespace;
use mokly_model::public_index::True;
use mokly_model::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use mokly_model::review_affected::ReviewSide;
use mokly_model::snapshot_records::{EntryRecord, RecordVisual};
use mokly_model::{canonical, projection, readers, routes};
use unimock::{MockFn, Unimock, matching};

use crate::error::Error;
use crate::stage_support::{active, writer};
use crate::{assembly_views, comparison_files, comparison_output, identity};

use super::marker_support::{LIGHT, generation, visual};
use super::support::comparison;

const DESKTOP: Viewport = Viewport::Desktop;
const MOBILE: Viewport = Viewport::Mobile;
const SAME: &str = "<p>Same</p>";
const STYLED: &str = "<link rel=\"stylesheet\" href=\"../theme.css\"><p>Same</p>";
const BASE_STYLE: &[u8] = b"p { color: blue; }";
const HEAD_STYLE: &[u8] = b"p { color: red; }";

#[test]
fn static_generation_marks_only_equal_same_path_views_and_keeps_before_documents() {
    let before_views = [
        ("equal", DESKTOP, SAME),
        ("different", DESKTOP, "<p>Before</p>"),
        ("style", DESKTOP, STYLED),
        ("screen", DESKTOP, "<strong>Old component markup</strong>"),
        ("earlier", DESKTOP, SAME),
        ("Case", DESKTOP, SAME),
        ("axes", MOBILE, SAME),
        ("old", DESKTOP, SAME),
        ("embedded", DESKTOP, SAME),
        (
            "embedding",
            DESKTOP,
            "<iframe src=\"../embedded/index.desktop.html\"></iframe>",
        ),
    ];
    let head_views = [
        ("equal", DESKTOP, SAME),
        ("different", DESKTOP, "<p>After</p>"),
        ("style", DESKTOP, STYLED),
        ("screen", DESKTOP, "<strong>New component markup</strong>"),
        ("moved", DESKTOP, SAME),
        ("case", DESKTOP, SAME),
        ("axes", DESKTOP, SAME),
        ("embedded", DESKTOP, SAME),
    ];
    let head_reads = Arc::new(Mutex::new(Vec::new()));
    let mut comparison = comparison(
        Arc::new(generation(
            &before_views,
            ReviewSide::Before,
            BASE_STYLE,
            Default::default(),
        )),
        Arc::new(generation(
            &head_views,
            ReviewSide::After,
            HEAD_STYLE,
            head_reads.clone(),
        )),
    );
    let removed = &mut comparison.snapshot.removed_entries[0].entry;
    *removed = EntryRecord::Screen {
        metadata: removed.metadata().clone(),
        visual: RecordVisual {
            variant_of: None,
            color_schemes: vec![LIGHT],
            prop_schema: visual().prop_schema,
            props: BTreeMap::new(),
            controls: BTreeMap::new(),
        },
        address: None,
        use_case_paths: vec![],
    };
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let model = &comparison.after.catalogue().model;
    let keys = projection_index::keys(comparison.after.as_ref());
    let mut index = projection::index(model, &keys, &publication);
    let mut details = projection::pending_details(model, &index, &keys);
    for (path, detail) in &mut details {
        let earlier = match path.as_str() {
            "moved" => "earlier",
            "case" => "Case",
            path => path,
        };
        detail.before = Some(ReviewEntryAddress {
            path: earlier.into(),
            title: earlier.into(),
            props: None,
            supplied_slots: None,
        });
        let view = &mut detail.views[0];
        view.state = Some(match path.as_str() {
            "style" | "different" => ReviewState::Changed,
            "axes" => ReviewState::Added,
            _ => ReviewState::Unchanged,
        });
        view.ignored_ids = Some(vec![]);
        view.resource_evidence = Some(ViewEvidence {
            rules: vec![],
            resources: vec![],
        });
    }
    details.get_mut("style").unwrap().reasons = Some(vec![EntryChangeReason::Dependency {
        path: "theme.css".into(),
    }]);
    assert_eq!(
        comparison.after.resource("theme.css").unwrap().as_deref(),
        Some(HEAD_STYLE)
    );

    let (mut stage, writes) = writer(active());
    assembly_views::write(comparison.after.as_ref(), &mut details, &mut stage).unwrap();
    let head_writes = std::mem::take(&mut *head_reads.lock().unwrap());
    assert_eq!(head_writes.len(), head_views.len());
    comparison_output::append(
        &comparison,
        &mut index,
        &mut details,
        &mut stage,
        b"shell",
        "mokly.config.json",
        &[],
    )
    .unwrap();
    identity::finalize(&mut index, &mut details, &mut stage).unwrap();
    let writes = writes.lock().unwrap();
    let files = writes.sorted();
    let current = namespace::generated(&routes::view("equal", DESKTOP, LIGHT));
    assert!(
        std::str::from_utf8(files[current.as_str()])
            .unwrap()
            .contains("data-mokly-frame-probe")
    );
    let read = |path: &str| readers::detail(std::str::from_utf8(files[path]).unwrap()).unwrap();
    for (path, expected) in [
        ("equal", Some(True)),
        ("different", None),
        ("style", Some(True)),
        ("screen", None),
        ("moved", None),
        ("case", None),
        ("axes", None),
        ("embedded", Some(True)),
    ] {
        let detail = read(&namespace::viewer(&format!("entries/{path}.json")));
        assert_eq!(detail.views[0].same_document, expected, "{path}");
        assert_eq!(
            detail.detail_id,
            canonical::detail_id(&detail).unwrap(),
            "{path}"
        );
    }
    let root = index.comparison_url.0.unwrap();
    assert_eq!(
        read(&format!("{root}entries/old.json")).views[0].same_document,
        None
    );
    let snapshots: Vec<_> = before_views
        .iter()
        .map(|(path, viewport, _)| {
            let route = routes::view(path, *viewport, LIGHT);
            format!(
                "{root}{}",
                routes::comparison_snapshot(
                    ReviewSide::Before,
                    &format!("mokly-generated/{route}")
                )
            )
        })
        .filter(|path| !files.contains_key(path.as_str()))
        .collect();
    assert_eq!(snapshots, Vec::<String>::new());
    assert_eq!(
        files[format!("{root}snapshots/before/mokly-generated/theme.css").as_str()],
        BASE_STYLE
    );
    assert_eq!(
        *head_reads.lock().unwrap(),
        [
            "different/index.desktop.html",
            "embedded/index.desktop.html",
            "equal/index.desktop.html",
            "screen/index.desktop.html",
            "style/index.desktop.html",
        ]
    );
}

#[test]
fn a_failed_head_render_on_an_eligible_route_fails_the_before_write() {
    let before = generation(
        &[("home", DESKTOP, SAME)],
        ReviewSide::Before,
        BASE_STYLE,
        Default::default(),
    )
    .no_verify_in_drop();
    let plans = before.plans();
    let route = routes::view("home", DESKTOP, LIGHT);
    let head = Unimock::new((
        RenderGenerationMock::plans
            .some_call(matching!())
            .returns(plans.clone()),
        RenderGenerationMock::render
            .some_call(matching!())
            .answers_arc(Arc::new(move |_, path: &str| {
                assert_eq!(path, route);
                Err(GraphError::InputsChanged {
                    path: "specs/home.screen.html".into(),
                })
            })),
    ));
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let model = &before.catalogue().model;
    let keys = projection_index::keys(&before);
    let index = projection::index(model, &keys, &publication);
    let mut details = projection::pending_details(model, &index, &keys);
    details.get_mut("home").unwrap().before = Some(ReviewEntryAddress {
        path: "home".into(),
        title: "Home".into(),
        props: None,
        supplied_slots: None,
    });
    let (mut stage, _) = writer(active());
    let result = comparison_files::write_before(
        &before,
        &head,
        &mut details,
        &mut stage.comparison().unwrap(),
    );
    assert!(
        matches!(&result, Err(Error::InputsChanged { path }) if path == Path::new("specs/home.screen.html")),
        "expected a mapped input error, got {result:?}"
    );
}
