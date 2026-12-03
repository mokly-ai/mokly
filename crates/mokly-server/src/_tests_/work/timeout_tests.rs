//! Fake time and retained page gates protect timeout and replacement ordering.

use std::future::Future;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::task::{Context, Poll, Waker};
use std::time::Duration;

use axum::body::Bytes;
use mokly_catalogue::diagnostic::Warning;
use mokly_model::data::Props;
use mokly_model::usage::CatalogueUsage;
use tokio::sync::oneshot;

use crate::asset_streams::AssetRequest;
use crate::assets::{File, Stylesheet};
use crate::backend::{AuthoredRequest, Documents, PreviewDocument};
use crate::background_read::BackgroundRead;
use crate::error::Result;
use crate::render_request::Rejection;
use crate::work::Work;

use super::support::{blocked, blocked_with, cleanup, job, lease, release};

#[tokio::test(start_paused = true)]
async fn ten_second_deadline_uses_fake_time_and_active_work_drains() {
    let (_mock, work, documents, _started, gate, calls) = blocked_with(1, true, 1);
    let cloned = work.clone();
    let active_documents = documents.clone();
    let task = tokio::spawn(async move {
        cloned
            .preview(job(active_documents, "one", "home", lease()))
            .await
    });
    while calls.load(Ordering::SeqCst) == 0 {
        tokio::task::yield_now().await;
    }
    tokio::time::advance(Duration::from_millis(9_999)).await;
    assert!(!task.is_finished());
    tokio::time::advance(Duration::from_millis(1)).await;
    assert!(matches!(task.await.unwrap(), Err(Rejection::RenderFailed)));
    release(&gate);
    work.stop().await;
    assert!(matches!(
        work.preview(job(documents.clone(), "closed", "home", lease()))
            .await,
        Err(Rejection::Capacity)
    ));
}

#[tokio::test]
async fn only_the_latest_queued_edit_of_a_page_reaches_the_renderer() {
    let (_mock, work, documents, started, gate, calls) = blocked();
    let cloned = work.clone();
    let active_documents = documents.clone();
    let active = tokio::spawn(async move {
        cloned
            .preview(job(active_documents, "page", "old", lease()))
            .await
    });
    started.notified().await;
    let mut context = Context::from_waker(Waker::noop());
    let mut first = Box::pin(work.preview(job(documents.clone(), "page", "superseded", lease())));
    assert!(first.as_mut().poll(&mut context).is_pending());
    let mut latest = Box::pin(work.preview(job(documents.clone(), "page", "latest", lease())));
    assert!(latest.as_mut().poll(&mut context).is_pending());
    assert!(matches!(
        first.as_mut().poll(&mut context),
        Poll::Ready(Err(Rejection::StaleRevision))
    ));
    assert!(matches!(
        active.await.unwrap(),
        Err(Rejection::StaleRevision)
    ));
    release(&gate);
    assert!(latest.await.is_ok());
    work.stop().await;
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[tokio::test(start_paused = true)]
async fn a_timed_out_job_keeps_its_page_gate_until_the_renderer_stops() {
    let (_mock, work, documents, _started, gate, calls) = blocked_with(2, true, 1);
    let _cleanup = cleanup(gate.clone());
    let cloned = work.clone();
    let active_documents = documents.clone();
    let active = tokio::spawn(async move {
        cloned
            .preview(job(active_documents, "page", "old", lease()))
            .await
    });
    while calls.load(Ordering::SeqCst) == 0 {
        tokio::task::yield_now().await;
    }
    tokio::time::advance(Duration::from_secs(10)).await;
    assert!(matches!(
        active.await.unwrap(),
        Err(Rejection::RenderFailed)
    ));
    let mut next = Box::pin(work.preview(job(documents.clone(), "page", "next", lease())));
    assert!(
        next.as_mut()
            .poll(&mut Context::from_waker(Waker::noop()))
            .is_pending()
    );
    assert_eq!(work.workers.available_permits(), 1);
    release(&gate);
    while work.workers.available_permits() != 2 {
        tokio::task::yield_now().await;
    }
    assert!(next.await.is_ok());
    work.stop().await;
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[tokio::test(start_paused = true)]
async fn stop_waits_for_a_detached_preview_to_drop_its_documents() {
    let (_mock, work, documents, started, gate, _) = blocked();
    let _cleanup = cleanup(gate.clone());
    let (drop_started, wait_for_drop) = oneshot::channel();
    let (release_drop, wait_for_release) = oneshot::channel();
    let active_documents = Arc::new(DocumentsWithBlockedDrop {
        documents: documents.clone(),
        drop_gate: Some((drop_started, wait_for_release)),
    });
    let mut active = work.preview(job(active_documents, "page", "old", lease()));
    let mut context = Context::from_waker(Waker::noop());
    assert!(active.as_mut().poll(&mut context).is_pending());
    started.notified().await;
    {
        let mut replacement = work.preview(job(documents, "page", "new", lease()));
        assert!(replacement.as_mut().poll(&mut context).is_pending());
        assert!(matches!(active.await, Err(Rejection::StaleRevision)));
    }
    release(&gate);
    wait_for_drop.await.unwrap();

    let mut stop = work.stop();
    let stopping = stop.as_mut().poll(&mut context);
    release_drop.send(()).unwrap();
    assert_eq!(
        stopping,
        Poll::Pending,
        "stop returned while the detached preview was still dropping its documents"
    );
    stop.await;
}

#[tokio::test(start_paused = true)]
async fn a_detached_preview_keeps_its_page_reserved_until_documents_drop() {
    let (_mock, work, documents, started, gate, calls) = blocked_with(2, false, 0);
    let _cleanup = cleanup(gate.clone());
    let (drop_started, wait_for_drop) = oneshot::channel();
    let (release_drop, wait_for_release) = oneshot::channel();
    let active_documents = Arc::new(DocumentsWithBlockedDrop {
        documents: documents.clone(),
        drop_gate: Some((drop_started, wait_for_release)),
    });
    let mut active = work.preview(job(active_documents, "page", "old", lease()));
    let mut context = Context::from_waker(Waker::noop());
    assert!(active.as_mut().poll(&mut context).is_pending());
    started.notified().await;
    {
        let mut replacement = work.preview(job(documents.clone(), "page", "new", lease()));
        assert!(replacement.as_mut().poll(&mut context).is_pending());
        assert!(matches!(active.await, Err(Rejection::StaleRevision)));
    }
    release(&gate);
    wait_for_drop.await.unwrap();

    let mut next = work.preview(job(documents, "page", "next", lease()));
    assert!(next.as_mut().poll(&mut context).is_pending());
    assert_eq!(
        (
            work.workers.available_permits(),
            calls.load(Ordering::SeqCst)
        ),
        (1, 1),
        "another edit entered preview work while the detached preview was dropping its documents"
    );
    release_drop.send(()).unwrap();
    assert!(next.await.is_ok());
    work.stop().await;
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

struct DocumentsWithBlockedDrop {
    documents: Arc<dyn Documents>,
    drop_gate: Option<(oneshot::Sender<()>, oneshot::Receiver<()>)>,
}

impl Drop for DocumentsWithBlockedDrop {
    fn drop(&mut self) {
        let (started, release) = self.drop_gate.take().unwrap();
        let _ = started.send(());
        let _ = release.blocking_recv();
    }
}

impl Documents for DocumentsWithBlockedDrop {
    fn background_read(&self, route: &str) -> Result<Option<BackgroundRead>> {
        self.documents.background_read(route)
    }

    fn generated(&self, route: &str) -> Result<Option<File>> {
        self.documents.generated(route)
    }

    fn element_map(&self, route: &str) -> Result<Option<Bytes>> {
        self.documents.element_map(route)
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

    fn authored_request(&self, path: String) -> Option<AuthoredRequest> {
        self.documents.authored_request(path)
    }

    fn preview(&self, route: &str, props: &Props) -> Result<PreviewDocument> {
        self.documents.preview(route, props)
    }
}
