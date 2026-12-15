//! A packed lead input keeps validated bytes, closure, facts, and cache rules.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::cache::{Artifact, RenderCacheMock};
use crate::comparison_proof::{ComparisonRead, ProofMode};
use crate::document_codec::EncodedView;
use crate::key::NodeKey;
use crate::policy::{PublicFile, PublicPolicyMock};
use crate::resource_inputs::ResourceInputsMock;
use crate::types::RenderGeneration;
use crate::view_validation::ViewValidation;

use super::collection_support::{self, warning};

const ROUTE: &str = "page-000/index.html";

#[test]
fn installing_a_packed_lead_keeps_the_document_closure_identity_and_validation() {
    let ordinary = collection_support::probe_with_asset(asset_source());
    let original = ordinary.session.validation_input(ROUTE, false).unwrap();
    let identity = EncodedView::comparison_identity(&original.artifact).unwrap();
    let cache = Arc::new(Mutex::new(CacheState::default()));
    let probe =
        collection_support::probe_with_asset_and_cache(asset_source(), cache_mock(cache.clone()));
    let validation = Arc::new(ViewValidation::new(Arc::new(AtomicBool::new(false))));
    let pass = probe
        .session
        .for_view_pass(validation.clone(), None)
        .unwrap();
    let packed = validation.read_lead(&probe.session, ROUTE).unwrap();

    assert!(validation.recorded(ROUTE));
    assert_eq!(
        pass.comparison_identity(ComparisonRead::Document, ROUTE, ProofMode::Retained),
        None
    );
    let slot = validation
        .install_lead(&probe.session, ROUTE, packed, None)
        .unwrap();
    let installed = pass.comparison_document(ROUTE).unwrap();
    assert_eq!(installed.bytes, original.artifact.bytes);
    assert_eq!(
        EncodedView::comparison_identity(&installed).unwrap(),
        identity
    );
    let evidence = pass.retained_document_evidence(ROUTE).unwrap();
    assert_eq!(evidence.closure.files, BTreeSet::from(["icon.png".into()]));
    assert_eq!(
        serde_json::to_value(&evidence.closure).unwrap(),
        serde_json::to_value(&original.closure).unwrap()
    );
    assert_eq!(evidence.identity, identity);

    drop(slot);
    assert_eq!(
        pass.comparison_identity(ComparisonRead::Document, ROUTE, ProofMode::Retained),
        None
    );
    assert_eq!(*probe.renders.lock().unwrap(), ["page-000"]);
    let summary = validation.finish(&probe.session).unwrap();
    assert_eq!(summary.documents, 1);
    assert_eq!(
        summary.warnings,
        [warning("page-000"), warning("preparation")]
    );
    assert_eq!(summary.closure, BTreeSet::from(["icon.png".into()]));
}

#[test]
fn installing_a_lead_inserts_only_on_an_equal_key_cache_miss() {
    for (hit, base, restored_insert) in [
        (false, Some(true), 1),
        (false, Some(false), 0),
        (false, None, 0),
        (true, Some(true), 0),
    ] {
        let state = Arc::new(Mutex::new(CacheState::default()));
        let probe = collection_support::probe_with_asset_and_cache(
            asset_source(),
            cache_mock(state.clone()),
        );
        let validation = Arc::new(ViewValidation::new(Arc::new(AtomicBool::new(false))));
        let pass = probe
            .session
            .for_view_pass(validation.clone(), None)
            .unwrap();
        let packed = validation.read_lead(&probe.session, ROUTE).unwrap();
        let (key, original) = state.lock().unwrap().inserts[0].clone();
        if hit {
            state.lock().unwrap().hit = Some((key.clone(), original.clone()));
        }
        let different_key = NodeKey("historical key".into());
        let base_key = base.map(|equal| if equal { &key } else { &different_key });
        let _slot = validation
            .install_lead(&probe.session, ROUTE, packed, base_key)
            .unwrap();
        let installed = pass.comparison_document(ROUTE).unwrap();
        assert_eq!(Arc::ptr_eq(&original, &installed), hit);
        assert_eq!(installed.bytes, original.bytes);
        let keys: Vec<_> = state
            .lock()
            .unwrap()
            .inserts
            .iter()
            .map(|(key, _)| key.clone())
            .collect();
        assert_eq!(
            keys,
            vec![key; 1 + restored_insert],
            "hit={hit}, base={base:?}"
        );
    }
}

#[derive(Default)]
struct CacheState {
    hit: Option<(NodeKey, Arc<Artifact>)>,
    inserts: Vec<(NodeKey, Arc<Artifact>)>,
}

fn asset_source() -> Arc<Unimock> {
    Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(Some(Node {
                    identity: "/repo/icon.png".into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::File,
                }))
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("icon-digest".into())),
        PublicPolicyMock::check
            .some_call(matching!("icon.png"))
            .returns(Ok(PublicFile {
                path: "icon.png".into(),
                absolute: "/repo/icon.png".into(),
            })),
        ResourceInputsMock::record
            .some_call(matching!("page-000/index.html", "icon.png", _))
            .returns(())
            .once(),
        ResourceInputsMock::retain
            .some_call(matching!("page-000/index.html"))
            .returns(()),
        ResourceInputsMock::paths
            .some_call(matching!("page-000/index.html"))
            .returns(BTreeMap::new()),
        ResourceInputsMock::release
            .some_call(matching!("page-000/index.html"))
            .returns(()),
    )))
}

fn cache_mock(state: Arc<Mutex<CacheState>>) -> Arc<Unimock> {
    let entries = state.clone();
    Arc::new(Unimock::new((
        RenderCacheMock::get
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, key| {
                entries
                    .lock()
                    .unwrap()
                    .hit
                    .as_ref()
                    .filter(|(stored, _)| stored == key)
                    .map(|(_, artifact)| artifact.clone())
            })),
        RenderCacheMock::insert
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, key, artifact| {
                state.lock().unwrap().inserts.push((key, artifact));
            })),
    )))
}
