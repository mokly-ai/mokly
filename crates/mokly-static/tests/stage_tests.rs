//! An unfinished stage stays private and cleanup removes it as one unit.

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_compare::comparison_types::{ViewKey, ViewSink};
use mokly_graph::cache::Artifact;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::composition::Composed;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::routes;
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props::{ComponentWireValue, StringTag};
use mokly_platform::rename::SystemRename;
use mokly_static::assembly_pass::ViewOutput;
use mokly_static::error::Error;
use mokly_static::filesystem::SystemFiles;
use mokly_static::location::Boundary;
use mokly_static::transaction::{Cancellation, OutputTransactions, Transaction, Transactions};
use unimock::{MockFn, Unimock, matching};

struct Active;

impl Cancellation for Active {
    fn requested(&self) -> bool {
        false
    }
}

fn reserve(root: &Path) -> Box<dyn Transaction> {
    OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    }
    .open(
        &root.join("site"),
        Boundary {
            allowed: root.into(),
            lexical_allowed: None,
            roots: vec![],
            inputs: vec![],
        },
    )
    .unwrap()
}

#[test]
fn a_stage_that_is_gone_is_not_made_again() {
    let temporary = tempfile::tempdir().unwrap();
    let private = dunce::canonicalize(temporary.path())
        .unwrap()
        .join("private");
    fs::create_dir(&private).unwrap();
    let transaction = reserve(&private);
    let mut writer = transaction.open_stage(Arc::new(Active)).unwrap();
    let stage = transaction.recovery_path().join("stage");
    for (path, gone) in [("a/index.html", &stage), ("b/index.html", &private)] {
        fs::remove_dir_all(gone).unwrap();
        let written = writer.write(path, b"late");
        assert!(matches!(written, Err(Error::Destination { path }) if path == stage));
        assert!(!gone.exists());
    }
}

fn open(root: &Path) -> Box<dyn Transaction> {
    let transaction = reserve(root);
    let mut writer = transaction.open_stage(Arc::new(Active)).unwrap();
    writer.write("index.html", b"head").unwrap();
    let stage = transaction.recovery_path().join("stage");
    let pending = stage.join(routes::comparison_generation(".pending"));
    fs::create_dir_all(&pending).unwrap();
    fs::write(pending.join("preview.html"), b"pending").unwrap();
    transaction
}

#[test]
fn an_incomplete_stage_cannot_be_installed() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let transaction = open(&root);
    assert!(
        matches!(transaction.install(&Active), Err(Error::Unexpected { path }) if path == transaction.recovery_path().join("stage"))
    );
    assert!(!transaction.output().exists());
    assert!(!transaction.recovery_path().exists());
}

#[test]
fn abandon_removes_the_partial_stage_and_pending_comparison() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let transaction = open(&root);
    transaction.abandon().unwrap();
    assert!(!transaction.output().exists());
    assert!(!transaction.recovery_path().exists());
}

#[test]
fn failed_view_pass_abandons_spilled_base_usage_with_the_stage() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let transaction = reserve(&root);
    let stage = transaction.open_stage(Arc::new(Active)).unwrap();
    let route = "home/index.desktop.html";
    let key = ViewKey {
        viewport: Some(Viewport::Desktop),
        color_scheme: ColorScheme::Light,
    };
    let before = Arc::new(Unimock::new(
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(BTreeMap::from([(
                route.into(),
                DocumentPlan {
                    resource_key: route.into(),
                    key: NodeKey(route.into()),
                    route: route.into(),
                    entry: 0,
                    viewport: key.viewport,
                    color_scheme: key.color_scheme,
                    stylesheets: vec![],
                },
            )])),
    ));
    let artifact = Artifact {
        bytes: b"<p>Before</p>".to_vec(),
        content_type: "text/html".into(),
        fragment: None,
        document: Some(Composed {
            tree: vec![],
            usage: CatalogueUsage::Ready {
                instances: vec![ComponentInstanceRecord {
                    key: "i".into(),
                    id: "i".into(),
                    component_id: "button".into(),
                    owner: ComponentInputOwner::Entry,
                    slot_key: None,
                    order: 0,
                    props: BTreeMap::from([(
                        "label".into(),
                        ComponentWireValue::String(StringTag::Value, "x".repeat(8 * 1024 * 1024)),
                    )]),
                    props_key: "label".into(),
                    source: None,
                }],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
    };
    {
        let output = ViewOutput::new(stage, Arc::new(Unimock::new(())), before).unwrap();
        output.view(key, Some((route, &artifact)), None).unwrap();
        let error = output
            .view(key, Some(("missing", &artifact)), None)
            .unwrap_err();
        let mokly_compare::error::Error::ViewOutput { source } = error else {
            panic!("expected the view write error");
        };
        assert!(
            matches!(*source.downcast::<Error>().unwrap(), Error::Invalid { path } if path == "missing")
        );
    }
    let staged = fs::read_dir(transaction.recovery_path().join("stage")).unwrap();
    let staged: Vec<_> = staged.map(|entry| entry.unwrap().file_name()).collect();
    let pending = routes::comparison_generation(".pending");
    assert_eq!(staged, [pending.split('/').next().unwrap()]);
    transaction.abandon().unwrap();
    assert!(!transaction.recovery_path().exists());
    assert!(!transaction.output().exists());
}
