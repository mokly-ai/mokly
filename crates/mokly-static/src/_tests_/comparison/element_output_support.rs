//! Mocked render generations with current and removed view maps.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_compare::comparison_types::{ViewKey, ViewSink};
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderGenerationMock};
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::{EntryContent, ModelEntry, VisualEntry};
use mokly_model::element_map::{
    ElementMapV1, ElementRow, ElementSource, FNV1A_OFFSET_BASIS, extend_tag_checksum, tag_digest,
};
use mokly_model::output::artifact::File;
use mokly_model::output::ownership::Ownership;
use mokly_model::output::validation::{INDEX, MARKER};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::snapshot_records::{EntryRecord, RecordVisual};
use mokly_model::{canonical, routes, versions};
use unimock::{MockFn, Unimock, matching};

use crate::assembly::Assembler;
use crate::assembly_pass::{PassChanges, ViewOutput};
use crate::assembly_support::{assembler, config, request};
use crate::stage_support::{active, writer};

use super::support::{artifact, catalogue, comparison};

pub(super) fn map(line: usize) -> Vec<u8> {
    canonical::to_string(&ElementMapV1 {
        schema_version: versions::ELEMENT_MAP,
        count: 1,
        tag_checksum: extend_tag_checksum(FNV1A_OFFSET_BASIS, tag_digest("p")),
        strings: vec!["p".into(), "specs/page.page.html".into()],
        regions: vec![],
        rows: vec![ElementRow(
            0,
            0,
            None,
            None,
            None,
            None,
            Some(ElementSource(1, line, 1)),
            FNV1A_OFFSET_BASIS,
        )],
    })
    .unwrap()
    .into_bytes()
}

fn generation(
    entries: Vec<(ModelEntry, Option<usize>)>,
    first_key: usize,
) -> Arc<dyn RenderGeneration> {
    let mut catalogue = catalogue("placeholder");
    catalogue.model.entries.clear();
    let mut plans = BTreeMap::new();
    let mut maps = BTreeMap::new();
    let scheme = ColorScheme::Light;
    for (entry, (model, line)) in entries.into_iter().enumerate() {
        let path = &model.metadata.path;
        let viewports = match model.content.kind() {
            EntryKind::Screen | EntryKind::Component => {
                &[Some(Viewport::Mobile), Some(Viewport::Desktop)][..]
            }
            _ => &[None][..],
        };
        for viewport in viewports {
            let route = viewport.map_or_else(
                || routes::document(path, scheme),
                |viewport| routes::view(path, viewport, scheme),
            );
            let key = NodeKey(format!("{:064x}", first_key + plans.len()));
            plans.insert(
                route.clone(),
                DocumentPlan {
                    resource_key: key.0.clone(),
                    route: route.clone(),
                    key,
                    entry,
                    viewport: *viewport,
                    color_scheme: scheme,
                    stylesheets: vec![],
                },
            );
            maps.insert(route, line.map(|line| Arc::<[u8]>::from(map(line))));
        }
        catalogue.model.entries.push(model);
    }
    Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                let mut rendered = artifact();
                Arc::make_mut(&mut rendered).elements = maps[route].clone();
                Ok(rendered)
            })),
        RenderGenerationMock::resource_routes
            .each_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .each_call(matching!())
            .returns(BTreeSet::<String>::new()),
    )))
}

pub(super) fn build(line: usize) -> (CatalogueReadModel, Ownership, Vec<File>) {
    build_through_view_pass(line)
}

pub(super) fn build_through_view_pass(line: usize) -> (CatalogueReadModel, Ownership, Vec<File>) {
    let visual = VisualEntry {
        color_schemes: vec![ColorScheme::Light],
        prop_schema: serde_json::from_str(
            r#"{"type":"object","properties":{},"additionalProperties":false}"#,
        )
        .unwrap(),
        props: Default::default(),
        controls: BTreeMap::new(),
        control_order: vec![],
    };
    let screen = EntryContent::Screen {
        visual: visual.clone(),
        address: None,
        use_case_paths: vec![],
    };
    let entry = |path: &str, content| ModelEntry {
        metadata: catalogue(path).model.entries.remove(0).metadata,
        content,
    };
    let current = generation(
        vec![
            (entry("current", screen.clone()), Some(line)),
            (entry("mapless", screen.clone()), None),
            (
                entry(
                    "component",
                    EntryContent::Component {
                        visual: visual.clone(),
                        element: None,
                        slots: vec![],
                        supplied_slots: vec![],
                        from_stories: false,
                        story: None,
                    },
                ),
                Some(3),
            ),
            (entry("page", EntryContent::Page), None),
            (
                entry(
                    "document",
                    EntryContent::Document {
                        color_schemes: vec![ColorScheme::Light],
                        resources: vec![],
                    },
                ),
                None,
            ),
        ],
        1,
    );
    let before = generation(vec![(entry("old", screen), Some(7))], 100);
    let mut result = comparison(before, current.clone());
    result.entries[0].kind = EntryKind::Screen;
    let removed = &mut result.snapshot.removed_entries[0];
    removed.entry = EntryRecord::Screen {
        metadata: removed.entry.metadata().clone(),
        visual: RecordVisual {
            variant_of: None,
            color_schemes: visual.color_schemes,
            prop_schema: visual.prop_schema,
            props: BTreeMap::new(),
            controls: visual.controls,
        },
        address: None,
        use_case_paths: vec![],
    };

    let config = config();
    let input = request(&config, current.as_ref());
    let (stage, writes) = writer(active());
    let before = result.before.clone();
    let output = ViewOutput::new(stage, current.clone(), before.clone()).unwrap();
    for plan in before.plans().values() {
        let rendered = before.render(&plan.route).unwrap();
        output
            .view(
                ViewKey {
                    viewport: plan.viewport,
                    color_scheme: plan.color_scheme,
                },
                Some((&plan.route, rendered.as_ref())),
                None,
            )
            .unwrap();
    }
    for plan in current.plans().values() {
        let rendered = current.render(&plan.route).unwrap();
        output
            .view(
                ViewKey {
                    viewport: plan.viewport,
                    color_scheme: plan.color_scheme,
                },
                None,
                Some((&plan.route, rendered.as_ref())),
            )
            .unwrap();
    }
    let artifact = assembler()
        .assemble_pass(input, output, PassChanges::Ready(&result))
        .unwrap();
    let mut writes = writes.lock().unwrap();
    let files = writes.sorted();
    let index = serde_json::from_slice(files[INDEX]).unwrap();
    let marker = Ownership::parse(files[MARKER]).unwrap();
    assert_eq!(marker.files, artifact.ownership.files);
    (index, marker, std::mem::take(&mut writes.files))
}
