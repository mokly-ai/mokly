//! Rendered map artifacts and real workers with mocked graph reads.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_graph::cache::Artifact;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::composition::Composed;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::application::Application;
use crate::backend::{Documents, GraphDocuments};
use crate::publication::Publications;
use crate::publication_support::ready;
use crate::warnings::TracingWarnings;
use crate::work::Workers;

pub(super) const MAP: &[u8] = b"{\"count\":0,\"regions\":[],\"rows\":[],\"schemaVersion\":1,\"strings\":[],\"tagChecksum\":2166136261}\n";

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
