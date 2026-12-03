//! Rendered map artifacts and real workers with mocked graph reads.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_graph::cache::Artifact;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderGenerationMock};
use mokly_html::composition::Composed;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{EntryContent, VisualEntry};
use mokly_model::routes;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::application::Application;
use crate::backend::{Documents, GraphDocuments};
use crate::comparison_support::historical_inputs;
use crate::publication::Publications;
use crate::publication_support::ready;
use crate::snapshot::{Projector, Snapshot, SnapshotFactory, SnapshotInput};
use crate::warnings::TracingWarnings;
use crate::work::Workers;

pub(super) const MAP: &[u8] = b"{\"count\":0,\"regions\":[],\"rows\":[],\"schemaVersion\":1,\"strings\":[],\"tagChecksum\":2166136261}\n";
pub(super) const COMPONENT_MAP: &[u8] = b"{\"count\":1,\"regions\":[],\"rows\":[[0,0,null,null,null,null,null,2166136261]],\"schemaVersion\":1,\"strings\":[\"div\"],\"tagChecksum\":1649648216}\n";
pub(super) const SCREEN: &str = "screen-0";
pub(super) const COMPONENT: &str = "components/action";

pub(super) fn artifact(elements: Option<&[u8]>) -> Arc<Artifact> {
    Arc::new(Artifact {
        bytes: b"<body></body>".to_vec(),
        elements: elements.map(Arc::from),
        document: Some(Composed {
            tree: vec![],
            usage: ready(),
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
        fragment: None,
        content_type: "text/html".into(),
    })
}

pub(super) fn documents(
    plans: BTreeMap<String, DocumentPlan>,
    render: impl Clause,
) -> Arc<dyn Documents> {
    Arc::new(GraphDocuments::new(
        Arc::new(Unimock::new((
            RenderGenerationMock::plans
                .some_call(matching!())
                .returns(plans),
            render,
        ))),
        Arc::new(Unimock::new(())),
        Arc::new(TracingWarnings),
        Arc::new(Unimock::new(())),
    ))
}

pub(super) fn projected_origin(render: impl Clause) -> Arc<Snapshot> {
    let (mut catalogue, mut plans) = historical_inputs();
    let template = catalogue.model.entries[0].clone();
    let scheme = ColorScheme::Light;
    let visual = VisualEntry {
        color_schemes: vec![scheme],
        prop_schema: Default::default(),
        props: BTreeMap::new(),
        controls: BTreeMap::new(),
        control_order: vec![],
    };
    for (path, content, viewport) in [
        (
            SCREEN,
            EntryContent::Screen {
                visual: visual.clone(),
                address: None,
                use_case_paths: vec![],
            },
            Some(Viewport::Mobile),
        ),
        (
            COMPONENT,
            EntryContent::Component {
                visual,
                element: None,
                slots: vec![],
                supplied_slots: vec![],
                from_stories: false,
                story: None,
            },
            Some(Viewport::Mobile),
        ),
        (
            "notes",
            EntryContent::Document {
                color_schemes: vec![scheme],
                resources: vec![],
            },
            None,
        ),
    ] {
        let mut entry = template.clone();
        entry.metadata.path = path.into();
        entry.content = content;
        let route = viewport.map_or_else(
            || routes::document(path, scheme),
            |viewport| routes::view(path, viewport, scheme),
        );
        let index = catalogue.model.entries.len();
        plans.insert(
            route.clone(),
            DocumentPlan {
                route,
                key: NodeKey(format!("{index:064x}")),
                resource_key: "resources".into(),
                entry: index,
                viewport,
                color_scheme: scheme,
                stylesheets: vec![],
            },
        );
        catalogue.model.entries.push(entry);
    }
    let generation: Arc<dyn RenderGeneration> = Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
        RenderGenerationMock::generation_key
            .each_call(matching!())
            .returns("b".repeat(64)),
        render,
    )));
    let documents = Arc::new(GraphDocuments::new(
        generation.clone(),
        Arc::new(Unimock::new(())),
        Arc::new(TracingWarnings),
        Arc::new(Unimock::new(())),
    ));
    Projector {
        deployment_id: "c".repeat(64),
        render_token: "secret".into(),
    }
    .create(
        generation,
        SnapshotInput {
            documents,
            revision: 1,
            config_path: "mokly.config.json".into(),
            base: None,
            assets: BTreeMap::new(),
        },
    )
    .unwrap()
}

pub(super) fn application(
    publications: Arc<dyn Publications>,
    diagnostics: Unimock,
) -> Application {
    let diagnostics = Arc::new(diagnostics);
    Application::new(
        publications,
        Arc::new(Unimock::new(())),
        Arc::new(Workers::new(1, diagnostics.clone())),
        diagnostics,
    )
}
