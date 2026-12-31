//! Match before document bytes to current visual details in a static generation.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::{ViewKey, ViewSink};
use mokly_compare::projection_index;
use mokly_model::axes::Viewport;
use mokly_model::detail_usage_read::UsageRead;
use mokly_model::evidence::ViewEvidence;
use mokly_model::namespace;
use mokly_model::public_index::True;
use mokly_model::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use mokly_model::review_affected::ReviewSide;
use mokly_model::snapshot_records::{EntryRecord, RecordVisual};
use mokly_model::{canonical, projection, readers, routes};

use crate::assembly_pass::ViewOutput;
use crate::comparison_files::generated_snapshot_path;
use crate::stage_support::{Writes, active, writer};
use crate::stage_writer::StageWriter;
use crate::{assembly_views, comparison_output, identity};

use super::marker_support::{
    LIGHT, PICTURE_PJP, PUBLIC_HTML, classified, generation, rendered_artifact, rendered_bytes,
    route, visual,
};
use super::marker_views;
use super::support::{comparison, pair};

const BASE_STYLE: &[u8] = b"p { color: blue; }";
const HEAD_STYLE: &[u8] = b"p { color: red; }";

#[test]
fn static_generation_keeps_only_different_or_required_before_documents() {
    let (stage, writes) = writer(active());
    assert_marker_and_retention(stage, &writes);
}

/// Check the markers and retained files after delivering every view to the pass.
pub(super) fn assert_marker_and_retention(stage: StageWriter, writes: &Mutex<Writes>) {
    let before_views = marker_views::before();
    let head_views = marker_views::head();
    let mut comparison = comparison(
        Arc::new(generation(&before_views, ReviewSide::Before, BASE_STYLE)),
        Arc::new(generation(&head_views, ReviewSide::After, HEAD_STYLE)),
    );
    let removed = &mut comparison.snapshot.removed_entries[0].entry;
    *removed = EntryRecord::Screen {
        metadata: removed.metadata().clone(),
        visual: RecordVisual {
            variant_of: None,
            color_schemes: vec![LIGHT],
            prop_schema: visual().prop_schema,
            props: Default::default(),
            controls: BTreeMap::new(),
        },
        address: None,
        use_case_paths: vec![],
    };
    comparison.entries.extend(classified(
        &before_views,
        &head_views,
        &["old", "unrecorded"],
    ));
    pair(&mut comparison);
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let model = &comparison.after.catalogue().model;
    let keys = projection_index::keys(comparison.after.as_ref());
    let mut index = projection::index(model, &keys, &publication);
    let mut details = projection::pending_details(model, &index, &keys);
    for (path, detail) in &mut details {
        let Some(view) = detail.views.first_mut() else {
            continue;
        };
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

    let output =
        ViewOutput::new(stage, comparison.after.clone(), comparison.before.clone()).unwrap();
    write_views(&output, &before_views, &head_views);
    let (mut stage, mut written) = output.finish();
    assert_eq!(stage.entries().len(), head_views.len());
    assembly_views::apply_staged(
        comparison.after.as_ref(),
        &mut details,
        &mut written.documents,
    )
    .unwrap();
    assert_eq!(written.documents.len(), 0);
    comparison_output::Output {
        index: &mut index,
        current_details: &mut details,
        stage: &mut stage,
        stub: b"shell",
        config_path: "mokly.config.json",
        viewer: &[],
    }
    .append(&comparison, written.before.unwrap())
    .unwrap();
    identity::finalize(
        &mut index,
        &details,
        &mut stage,
        comparison.after.as_ref(),
        &|_| {},
    )
    .unwrap();
    let writes = writes.lock().unwrap();
    let files = writes.sorted();
    let current = namespace::generated(&routes::view("equal", Viewport::Desktop, LIGHT));
    assert!(
        std::str::from_utf8(files[current.as_str()])
            .unwrap()
            .contains("data-mokly-frame-probe")
    );
    let read = |path: &str| {
        let text = std::str::from_utf8(files[path]).unwrap();
        let file: serde_json::Value = serde_json::from_str(text).unwrap();
        (file, readers::detail(text).unwrap())
    };
    for (path, expected) in [
        ("equal", Some(True)),
        ("different", None),
        ("style", Some(True)),
        ("screen", None),
        ("moved", None),
        ("case", None),
        ("axes", None),
        ("embedded", Some(True)),
        ("embedding", Some(True)),
        ("unrecorded", None),
    ] {
        let (file, detail) = read(&namespace::viewer(&format!("entries/{path}.json")));
        let view = detail.entries().next().unwrap().views().next().unwrap();
        assert_eq!(view.same_document(), expected.is_some(), "{path}");
        assert_eq!(
            view.usage(),
            UsageRead::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![]
            },
            "{path}"
        );
        assert_eq!(
            detail.detail_id(),
            canonical::detail_id(&file).unwrap(),
            "{path}"
        );
    }
    let root = index.comparison_url.0.unwrap();
    let (_, removed) = read(&format!("{root}entries/old.json"));
    let view = removed.entries().next().unwrap().views().next().unwrap();
    assert!(!view.same_document());
    let generation_files: Vec<_> = files
        .keys()
        .filter_map(|path| path.strip_prefix(&root))
        .collect();
    assert_eq!(
        generation_files,
        [
            "entries/old.json",
            "snapshots/before/bridge.HTML",
            "snapshots/before/bridge.shtml",
            "snapshots/before/frameset.htm",
            "snapshots/before/mokly-generated/Case/index.desktop.html",
            "snapshots/before/mokly-generated/axes/index.mobile.html",
            "snapshots/before/mokly-generated/different-kind/index.html",
            "snapshots/before/mokly-generated/different/index.desktop.html",
            "snapshots/before/mokly-generated/earlier/index.desktop.html",
            "snapshots/before/mokly-generated/embedded/index.desktop.html",
            "snapshots/before/mokly-generated/embedding/index.desktop.html",
            "snapshots/before/mokly-generated/frame-target/index.html",
            "snapshots/before/mokly-generated/framed-page/index.html",
            "snapshots/before/mokly-generated/object-target/index.html",
            "snapshots/before/mokly-generated/old/index.desktop.html",
            "snapshots/before/mokly-generated/public-target/index.html",
            "snapshots/before/mokly-generated/screen/index.desktop.html",
            "snapshots/before/mokly-generated/shtml-target/index.html",
            "snapshots/before/mokly-generated/srcdoc-target/index.html",
            "snapshots/before/mokly-generated/theme.css",
            "snapshots/before/mokly-generated/unrecorded/index.desktop.html",
            "snapshots/before/mokly-generated/uppercase-target/index.html",
            "snapshots/before/picture.pjp",
            "snapshots/before/quoted.css",
            "snapshots/before/wrapper.htm",
        ]
    );
    let documents: BTreeMap<_, _> = before_views
        .iter()
        .map(|&(path, viewport, html)| {
            let path = generated_snapshot_path(&route(path, viewport));
            (path, rendered_bytes(html))
        })
        .collect();
    for path in generation_files
        .iter()
        .filter(|path| documents.contains_key(**path))
    {
        assert_eq!(
            String::from_utf8_lossy(files[format!("{root}{path}").as_str()]),
            String::from_utf8_lossy(&documents[*path]),
            "{path}"
        );
    }
    assert_eq!(
        files[format!("{root}snapshots/before/wrapper.htm").as_str()],
        PUBLIC_HTML
    );
    assert_eq!(
        files[format!("{root}snapshots/before/picture.pjp").as_str()],
        PICTURE_PJP
    );
    assert_eq!(
        files[format!("{root}snapshots/before/mokly-generated/theme.css").as_str()],
        BASE_STYLE
    );
}
fn write_views(output: &ViewOutput, before: &[marker_views::View], after: &[marker_views::View]) {
    let mut head: BTreeMap<_, _> = after
        .iter()
        .map(|&(path, viewport, html)| (route(path, viewport), (viewport, rendered_artifact(html))))
        .collect();
    for &(path, viewport, html) in before {
        let route = route(path, viewport);
        let current = head.remove(&route);
        output
            .view(
                ViewKey {
                    viewport,
                    color_scheme: LIGHT,
                },
                Some((&route, &rendered_artifact(html))),
                current
                    .as_ref()
                    .map(|(_, artifact)| (route.as_str(), artifact.as_ref())),
            )
            .unwrap();
    }
    for (route, (viewport, artifact)) in head {
        output
            .view(
                ViewKey {
                    viewport,
                    color_scheme: LIGHT,
                },
                None,
                Some((&route, &artifact)),
            )
            .unwrap();
    }
}
