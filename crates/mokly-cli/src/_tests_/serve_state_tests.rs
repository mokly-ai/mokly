//! Each replacement backend takes the render records that its views reuse.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_cli::build::{BuildChanges, BuildSummary};
use mokly_cli::serve::PreparedServe;
use mokly_graph::cache::Artifact;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::composition::Composed;
use mokly_html::tree;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::usage::CatalogueUsage;
use mokly_server::changes::ChangeSource;
use mokly_server::evidence::Completion;
use mokly_server::host_origin::HostHeaders;
use mokly_server::snapshot::{Snapshot, SnapshotFactoryMock, SnapshotInput};
use mokly_source_interface::tree::SourceTreeMock;
use unimock::{MockFn, Unimock, matching};

use super::{NativeServeState, ServeStateFactory};
use crate::serve_changes::ChangeSources;
use crate::serve_rebuild::serve_rebuild_tests::{initial, warning_scopes};
use crate::serve_warnings::AttemptWarnings;

const ROUTE: &str = "home/index.mobile.html";

struct NoChanges;

impl ChangeSources for NoChanges {
    fn create(&self, _: &PreparedServe, _: Arc<dyn AttemptWarnings>) -> Arc<dyn ChangeSource> {
        Arc::new(Unimock::new(()))
    }
}

fn prepared() -> PreparedServe {
    let plan = DocumentPlan {
        resource_key: "resource".into(),
        route: ROUTE.into(),
        key: NodeKey("document".into()),
        entry: 0,
        viewport: None,
        color_scheme: ColorScheme::Light,
        stylesheets: vec![],
    };
    let catalogue = PreparedCatalogue {
        javascript: Default::default(),
        dependency_directories: Default::default(),
        model: CatalogueModel {
            entries: vec![],
            folders: vec![],
            sources: vec![],
            color_schemes: vec![],
        },
        inventory: Default::default(),
        templates: Default::default(),
        documents: Default::default(),
        slot_fragments: Default::default(),
        elements: Default::default(),
        prop_validators: Default::default(),
        warnings: vec![],
    };
    let artifact = Arc::new(Artifact {
        bytes: vec![],
        fragment: None,
        content_type: "text/html".into(),
        document: Some(Composed {
            tree: vec![tree::element("head", &[], vec![])],
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
            repository_loads: Default::default(),
        }),
    });
    PreparedServe {
        recheck_vite_setup: false,
        read_states: None,
        config: ResolvedConfig {
            input: Config::default(),
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: Default::default(),
            authored_inputs: vec![],
            roots: vec![],
        },
        generation: Arc::new(
            Unimock::new((
                RenderGenerationMock::plans
                    .each_call(matching!())
                    .returns(BTreeMap::from([(ROUTE.into(), plan)])),
                RenderGenerationMock::catalogue
                    .each_call(matching!())
                    .returns(catalogue),
                RenderGenerationMock::render
                    .each_call(matching!("home/index.mobile.html"))
                    .answers_arc(Arc::new(move |_, _| Ok(artifact.clone()))),
            ))
            .no_verify_in_drop(),
        ),
        summary: BuildSummary {
            changes: BuildChanges::Disabled,
            documents: 0,
            counts: Default::default(),
            warnings: vec![],
        },
    }
}

fn publication(input: SnapshotInput) -> Arc<Snapshot> {
    let mut snapshot = initial();
    let next = Arc::get_mut(&mut snapshot).unwrap();
    next.completed.insert(ROUTE.into(), Completion::Ready);
    next.document_keys.insert(ROUTE.into(), "document".into());
    Arc::get_mut(&mut next.generation).unwrap().documents = input.documents;
    snapshot
}

#[test]
fn a_hosted_replacement_shares_the_record_of_a_reused_view() {
    let states = NativeServeState {
        changes: Arc::new(NoChanges),
        tree: Arc::new(
            Unimock::new(
                SourceTreeMock::project
                    .each_call(matching!(_))
                    .answers(&|_, _| Ok(None)),
            )
            .no_verify_in_drop(),
        ),
        projector: Arc::new(Unimock::new((
            SnapshotFactoryMock::create
                .next_call(matching!(_, _))
                .answers(&|_, _, input| Ok(publication(input))),
            SnapshotFactoryMock::replace
                .next_call(matching!(_, _, _))
                .answers(&|_, _, input, _| Ok(publication(input))),
        ))),
        assets: BTreeMap::new(),
        base: None,
        host_origin: Some(HostHeaders::new(&"https://host.example".parse().unwrap()).unwrap()),
        failures: Arc::new(Unimock::new(())),
    };
    let scopes = warning_scopes();
    let old = states.create(&prepared(), 1, scopes.0.begin()).unwrap();
    old.documents.background(ROUTE).unwrap();
    let new = states
        .replace(&prepared(), 2, &old, scopes.0.begin())
        .unwrap();
    let shared = old.documents.render_record(ROUTE).unwrap();
    assert!(Arc::ptr_eq(
        &new.documents.render_record(ROUTE).unwrap(),
        &shared
    ));
}
