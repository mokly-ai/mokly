//! Close a staged comparison without reading its before documents again.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_graph::types::RenderGenerationMock;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_files::generated_snapshot_path;
use crate::comparison_pass_files::BeforeFiles;
use crate::stage_support::writer_with_spill_limit;

use super::marker_support::{classified, rendered_artifact};
use super::support::{catalogue, comparison, plans};

#[test]
fn the_pass_restores_only_equal_documents_reached_from_the_closed_embed_scan() {
    let mut catalogue = catalogue("home");
    let mut unused = catalogue.model.entries[0].clone();
    unused.metadata.path = "spare".into();
    catalogue.model.entries.push(unused);
    let mut planned = plans("home", 0);
    planned.extend(plans("spare", 1));
    let frame = b"<iframe src='mokly-generated/home/index.html'></iframe>";
    let before = Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue.clone()),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(planned.clone()),
        RenderGenerationMock::resource_routes
            .each_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .each_call(matching!())
            .returns(BTreeSet::from(["frame.html".into()])),
        RenderGenerationMock::resource_bytes
            .next_call(matching!("static/frame.html"))
            .returns(Ok(Some(frame.to_vec()))),
    )));
    let after = Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(planned),
    )));
    let (stage, writes) = writer_with_spill_limit(0);
    let mut result = comparison(before, after);
    let views = [
        ("home", None, "<p>Home</p>"),
        ("spare", None, "<p>Spare</p>"),
    ];
    result.entries = classified(&views, &views, &[], &[]);
    let home = rendered_artifact(views[0].2);
    let mut files = BeforeFiles::new(&stage, result.before.clone()).unwrap();
    files.write("home/index.html", &home, true).unwrap();
    files
        .write("spare/index.html", &rendered_artifact(views[1].2), true)
        .unwrap();
    let generation = files
        .close(&result, &mut BTreeMap::new(), &BTreeMap::new())
        .unwrap()
        .finish()
        .unwrap();

    let output = stage.finish(None).unwrap();
    let writes = writes.lock().unwrap();
    let files = writes.sorted();
    assert_eq!(output.ownership.files.len(), 2);
    assert_eq!(
        files[format!("{generation}{}", generated_snapshot_path("home/index.html")).as_str()],
        home.bytes
    );
    assert_eq!(
        files[format!(
            "{generation}{}",
            routes::comparison_snapshot(ReviewSide::Before, "frame.html")
        )
        .as_str()],
        frame
    );
    assert_eq!(writes.reads, [".before-documents/0"]);
    assert_eq!(writes.removed, [".before-documents"]);
}
