//! Each replacement backend takes the render records that its views reuse.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_cli::build::{BuildChanges, BuildSummary};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_cli::serve::PreparedServe;
use mokly_graph::cache::Artifact;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::composition::Composed;
use mokly_html::tree;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::usage::CatalogueUsage;
use mokly_server::application::{Application, HttpApplication};
use mokly_server::changes::ChangeSource;
use mokly_server::clock::MonotonicClock;
use mokly_server::diagnostics::TracingDiagnostics;
use mokly_server::evidence::Completion;
use mokly_server::host_origin::HostHeaders;
use mokly_server::live_port;
use mokly_server::preview::MemoryPreviews;
use mokly_server::publication::{PublicationWriter, SharedPublication};
use mokly_server::runtime::{ServerRuntime, TokioServer};
use mokly_server::snapshot::{Snapshot, SnapshotFactoryMock, SnapshotInput};
use mokly_server::work::Workers;
use mokly_source_interface::tree::SourceTreeMock;
use unimock::{MockFn, Unimock, matching};

use super::{NativeServeState, ServeStateFactory};
use crate::serve_changes::ChangeSources;
use crate::serve_live::ServeLive;
use crate::serve_rebuild::serve_rebuild_tests::{initial, warning_scopes};
use crate::serve_services::ServeOutput;
use crate::serve_warnings::AttemptWarnings;
use crate::terminal::{Terminal, TerminalMock};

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
        live: None,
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

fn live_selection(automatic: bool, terminal: Arc<dyn Terminal>) -> Arc<ServeLive> {
    Arc::new(ServeLive::new(
        automatic,
        Arc::new(Unimock::new(())),
        ServeOutput {
            terminal,
            style: Style {
                mode: Mode::Plain,
                color: false,
                ascii: false,
                columns: 100,
            },
            redactor: Arc::new(Redactor::default()),
        },
    ))
}

#[tokio::test]
async fn an_internal_enable_on_reload_opens_one_port_until_shutdown() {
    let main = TokioServer.bind(0).await.unwrap();
    let live = live_selection(true, Arc::new(Unimock::new(())));
    live.main_bound(main.address().port());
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
                .each_call(matching!(_, _))
                .answers(&|_, _, input| Ok(publication(input))),
            SnapshotFactoryMock::replace
                .each_call(matching!(_, _, _))
                .answers(&|_, _, input, _| {
                    let revision = input.revision;
                    Ok(publication(input).at_revision(revision))
                }),
        ))),
        assets: BTreeMap::new(),
        base: None,
        host_origin: None,
        live: Some(live),
        failures: Arc::new(Unimock::new(())),
    };
    let scopes = warning_scopes();
    let mut config = prepared();
    config.config.modules.disabled_live_parts.insert(0);
    let old = states.create(&config, 1, scopes.0.begin()).unwrap();
    assert!(old.documents.live_port().is_none());
    let publications = Arc::new(SharedPublication::new(old.clone()));
    let app = Arc::new(Application::new(
        publications.clone(),
        Arc::new(MemoryPreviews::new(
            Arc::new(MonotonicClock::default()),
            "test".into(),
        )),
        Arc::new(Workers::new(1, Arc::new(TracingDiagnostics))),
        Arc::new(TracingDiagnostics),
    ));
    let (stop, stopped) = tokio::sync::watch::channel(false);
    let mut serving = Box::pin(live_port::serve(app.clone(), stopped));
    assert!(futures_util::poll!(&mut serving).is_pending());
    let serving = tokio::spawn(serving);
    config.config.modules.disabled_live_parts.clear();
    let next = states.replace(&config, 2, &old, scopes.0.begin()).unwrap();
    let port = next.documents.live_port().unwrap();
    assert_ne!(port.number(), main.address().port());
    assert!(publications.replace(next.clone()));
    let client = reqwest::Client::builder().no_proxy().build().unwrap();
    let url = format!("http://127.0.0.1:{}", port.number());
    let response = tokio::time::timeout(std::time::Duration::from_secs(10), client.get(url).send())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(response.status().as_u16(), 404);
    assert!(response.headers().contains_key("content-security-policy"));
    config.config.modules.disabled_live_parts.insert(0);
    let another = states.replace(&config, 3, &next, scopes.0.begin()).unwrap();
    assert!(Arc::ptr_eq(&port, &another.documents.live_port().unwrap()));
    assert!(publications.replace(another));
    stop.send_replace(true);
    serving.await.unwrap().unwrap();
    app.stop_renders().await;
    assert!(
        tokio::net::TcpStream::connect(("127.0.0.1", port.number()))
            .await
            .is_err()
    );
}

#[tokio::test]
async fn a_failed_reservation_warns_once_and_returns_static_delivery() {
    let output = Arc::new(std::sync::Mutex::new(String::new()));
    let record = output.clone();
    let terminal = Arc::new(Unimock::new(
        TerminalMock::stderr
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, text| {
                record.lock().unwrap().push_str(text)
            })),
    ));
    let live = live_selection(false, terminal);
    live.main_bound(u16::MAX);
    let scopes = warning_scopes();
    for _ in 0..2 {
        let delivery = live
            .prepare(&prepared(), None, false, scopes.0.begin())
            .unwrap();
        assert!(delivery.port.is_none() && delivery.views.is_none());
    }
    let output = output.lock().unwrap();
    assert!(output.starts_with("[mokly/warning] Serve could not open a port for live screens, so every screen stays static: "));
    assert_eq!(output.lines().count(), 1);
}
