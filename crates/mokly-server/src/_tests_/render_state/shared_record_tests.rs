//! A hosted rebuild and the catalogue that it replaces share the record of a reused view.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::cache::Artifact;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::data::Props;
use mokly_model::instance_edits::InstanceEdits;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::asset_streams::AssetRequest;
use crate::assets::{File, Stylesheet};
use crate::backend::{
    AuthoredRequest, Documents, GraphDocuments, PreviewDocument, RenderRecord, RenderState,
};
use crate::error::Result;
use crate::evidence::Completion;
use crate::probe_completion::ProbeCompletions;
use crate::publication::{Publications, SharedPublication};
use crate::publication_support::{self, fixture_details, ready};
use crate::replacement::reuse_usage;
use crate::snapshot::{RebuildInstall, Snapshot};
use crate::warnings::RenderWarningsMock;

use super::super::{broken, diagnostic, plans};
use super::{artifact, document, hosted};

const ROUTE: &str = "screen-0/index.mobile.html";

type Render = std::result::Result<Arc<Artifact>, GraphError>;

/// A hosted backend whose renders of the view give the scripted results in order.
fn backend(renders: &'static [fn() -> Render]) -> GraphDocuments {
    let mut plan = plans().into_values().next().unwrap();
    plan.route = ROUTE.into();
    let next = AtomicUsize::new(0);
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(BTreeMap::from([(ROUTE.into(), plan)])),
        RenderGenerationMock::render
            .each_call(matching!("screen-0/index.mobile.html"))
            .answers_arc(Arc::new(move |_, _| {
                renders[next.fetch_add(1, Ordering::SeqCst)]()
            })),
    ))
    .no_verify_in_drop();
    let silent = Unimock::new(
        RenderWarningsMock::report
            .each_call(matching!(_, _))
            .returns(()),
    )
    .no_verify_in_drop();
    hosted(generation, Arc::new(silent))
}

fn passed() -> Render {
    Ok(document(&[], ready()))
}

fn refused() -> Render {
    Ok(artifact())
}

fn failed() -> Render {
    Err(broken())
}

/// Ready usage that differs from the usage of [`passed`].
fn other_usage() -> CatalogueUsage {
    fixture_details()
        .values()
        .flat_map(|detail| &detail.views)
        .map(|view| &view.usage)
        .find(|usage| matches!(usage, CatalogueUsage::Ready { .. }) && **usage != ready())
        .unwrap()
        .clone()
}

fn recovered() -> Render {
    Ok(document(&[], other_usage()))
}

/// A publication that already shows the ready usage of the view.
fn published(documents: Arc<dyn Documents>) -> Arc<Snapshot> {
    documents.background(ROUTE).unwrap();
    let mut snapshot = publication_support::snapshot(1, documents);
    let next = Arc::get_mut(&mut snapshot).unwrap();
    next.completed.insert(ROUTE.into(), Completion::Ready);
    next.document_keys.insert(ROUTE.into(), "document".into());
    Arc::make_mut(next.details.get_mut("screen-0").unwrap()).views[0].usage = ready();
    snapshot
}

/// The candidate of a rebuild, after the backend took its records.
fn candidate(previous: &Snapshot, documents: GraphDocuments) -> Arc<Snapshot> {
    let mut candidate = previous.at_revision(previous.index.revision + 1);
    let next = Arc::make_mut(&mut candidate);
    Arc::make_mut(&mut next.generation).documents = Arc::new(documents);
    candidate
}

fn failure(text: &str) -> Option<RenderState> {
    Some(RenderState::Failed(Arc::from([diagnostic(text)])))
}

#[test]
fn a_replacement_reads_only_the_probe_verdicts_of_the_replaced_catalogue() {
    let old = Arc::new(backend(&[passed, failed, failed, refused, passed]));
    let previous = published(old.clone());
    assert!(old.generated(ROUTE).is_err());
    assert_eq!(old.render_state(ROUTE), failure("render"));
    let new = backend(&[failed, failed]).with_replaced(&previous);
    assert_eq!(new.render_state(ROUTE), Some(RenderState::Rendered));
    assert!(old.generated(ROUTE).is_err());
    assert_eq!(new.render_state(ROUTE), Some(RenderState::Rendered));

    assert!(new.generated(ROUTE).is_err());
    assert_eq!(new.render_state(ROUTE), failure("render"));
    assert!(old.generated(ROUTE).is_err());
    assert_eq!(new.render_state(ROUTE), failure("frame probe"));
    assert_eq!(new.usage(ROUTE), Some(CatalogueUsage::Unavailable));
    assert!(new.generated(ROUTE).is_err());
    assert_eq!(new.render_state(ROUTE), failure("render"));
    old.render(ROUTE, false, |_| Ok(())).unwrap();
    assert_eq!(new.render_state(ROUTE), Some(RenderState::Rendered));

    let generation = Arc::downgrade(&old.generation);
    let replaced = Arc::downgrade(&old);
    drop((old, previous));
    assert!(replaced.upgrade().is_none(), "the replaced backend stays");
    assert!(generation.upgrade().is_none(), "the replaced graph stays");
    assert_eq!(new.usage(ROUTE), Some(ready()));
}

#[test]
fn a_rebuild_takes_the_usage_of_a_recovery_before_its_install() {
    let old = Arc::new(backend(&[passed, refused, recovered]));
    let previous = published(old.clone());
    let publication = SharedPublication::new(previous.clone());
    let stale = candidate(&previous, backend(&[]).with_replaced(&previous));
    assert!(old.generated(ROUTE).is_err());
    old.render(ROUTE, false, |_| Ok(())).unwrap();
    assert!(matches!(
        stale.install_rebuild(&previous, &publication),
        RebuildInstall::RefusedReuse
    ));

    let documents = backend(&[]).with_replaced(&previous);
    let mut details = previous
        .details
        .iter()
        .map(|(path, detail)| (path.clone(), detail.as_ref().clone()))
        .collect();
    let completed = reuse_usage(
        &mut details,
        &previous.index,
        &previous.document_keys,
        &documents,
        Some(&previous),
    );
    assert!(completed.contains_key(ROUTE));
    assert_eq!(details["screen-0"].views[0].usage, other_usage());
    assert!(matches!(
        candidate(&previous, documents).install_rebuild(&previous, &publication),
        RebuildInstall::Installed
    ));
}

type Step = Box<dyn FnOnce() + Send>;

/// Runs one step when the publisher reads the probe notices of this backend.
struct Interrupted {
    documents: Arc<GraphDocuments>,
    step: Arc<Mutex<Option<Step>>>,
}

impl Documents for Interrupted {
    fn generated(&self, route: &str) -> Result<Option<File>> {
        self.documents.generated(route)
    }
    fn stylesheet(&self, route: &str) -> Result<Option<Stylesheet>> {
        self.documents.stylesheet(route)
    }
    fn asset_request(&self, route: &str) -> Box<dyn AssetRequest> {
        self.documents.asset_request(route)
    }
    fn background(&self, route: &str) -> Result<Vec<Warning>> {
        self.documents.background(route)
    }
    fn report(&self, warnings: &[Warning], failed: bool) {
        self.documents.report(warnings, failed);
    }
    fn usage(&self, route: &str) -> Option<CatalogueUsage> {
        self.documents.usage(route)
    }
    fn probe_completions(&self) -> Option<&Arc<ProbeCompletions>> {
        let step = self.step.lock().unwrap().take();
        if let Some(step) = step {
            step();
        }
        self.documents.probe_completions()
    }
    fn render_record(&self, route: &str) -> Option<Arc<RenderRecord>> {
        self.documents.render_record(route)
    }
    fn authored_request(&self, path: String) -> Option<AuthoredRequest> {
        self.documents.authored_request(path)
    }
    fn preview(
        &self,
        route: &str,
        props: &Props,
        instances: &InstanceEdits,
    ) -> Result<PreviewDocument> {
        self.documents.preview(route, props, instances)
    }
}

#[test]
fn a_publisher_that_an_install_interrupts_still_publishes_the_late_refusal() {
    let old = Arc::new(backend(&[passed, refused]));
    let step = Arc::new(Mutex::new(None::<Step>));
    let previous = published(Arc::new(Interrupted {
        documents: old.clone(),
        step: step.clone(),
    }));
    let publication = Arc::new(SharedPublication::new(previous.clone()));
    let next = candidate(&previous, backend(&[]).with_replaced(&previous));
    let installed = Arc::new(OnceLock::new());
    *step.lock().unwrap() = Some(Box::new({
        let (publication, next, installed) = (publication.clone(), next.clone(), installed.clone());
        move || {
            let install = next.install_rebuild(&previous, publication.as_ref());
            assert!(matches!(install, RebuildInstall::Installed));
            assert!(old.generated(ROUTE).is_err());
            installed.set(()).unwrap();
        }
    }));
    publication.completed_probes().unwrap();

    assert!(installed.get().is_some(), "the install must interrupt");
    let current = publication.current();
    assert!(Arc::ptr_eq(&current.documents, &next.documents));
    assert_eq!(
        current.details["screen-0"].views[0].usage,
        CatalogueUsage::Unavailable
    );
}
