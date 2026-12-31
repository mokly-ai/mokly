//! Blocking graph admission, per-page replacement, cancellation, and draining.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, Weak};

use async_trait::async_trait;
use mokly_catalogue::diagnostic::Warning;
use mokly_graph::write_activity::WriteActivity;
use mokly_model::data::Props;
use mokly_model::instance_edits::InstanceEdits;
use tokio::sync::Semaphore;

use crate::asset_streams::AssetResult;
use crate::assets::{File, Stylesheet};
use crate::authored_delivery::{AuthoredAnswer, RequestHead};
use crate::backend::Documents;
use crate::background_dispatch::Dispatch;
use crate::diagnostics::Diagnostics;
use crate::error::Result;
use crate::foreground::Foreground;
use crate::live_files::LiveFile;
use crate::preview::{PreparedPreview, PreviewStore};
use crate::priority::Priority;
use crate::publication::Publications;
use crate::render_request::Rejection;
use crate::revision::RenderLease;
use crate::snapshot::Snapshot;
use crate::work_active::ActiveJobs;
use crate::work_page::Page;

/// Bound native HTTP and render scheduling to available machine parallelism.
pub fn parallelism(available: usize) -> u32 {
    available.clamp(1, 8) as u32
}

/// Validated input for one temporary render against a pinned publication.
pub struct PreviewJob {
    /// Documents of the requested publication.
    pub documents: Arc<dyn Documents>,
    /// Edit owner used to coalesce work.
    pub page_id: String,
    /// View route for the validated props.
    pub route: String,
    /// Complete validated props.
    pub props: Props,
    /// Accepted edits of instances inside the view.
    pub instances: InstanceEdits,
    /// Revision that the response reports.
    pub revision: u64,
    /// Validity of the publication while work is queued.
    pub lease: Arc<dyn RenderLease>,
    /// Store that prepares the response and later admits the bundle.
    pub previews: Arc<dyn PreviewStore>,
}

/// Injectable HTTP worker scheduler.
#[cfg_attr(test, unimock::unimock(api = WorkMock))]
#[async_trait]
pub trait Work: Send + Sync {
    /// Fixed native worker maximum; reading it performs no admission work.
    fn parallelism(&self) -> usize {
        1
    }
    /// Render one background document only when foreground admission is idle, and
    /// return its warnings unreported.
    async fn background(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
        dispatch: Arc<Dispatch>,
    ) -> Result<Vec<Warning>>;
    /// Resolve a generated document off the HTTP event loop. This and each method below print
    /// a failure where the work ends, so a client that disconnects cannot lose it, and the
    /// caller prints nothing more.
    async fn generated(&self, documents: Arc<dyn Documents>, route: String)
    -> Result<Option<File>>;
    /// Render a declared document for the isolated frame origin.
    async fn generated_on_live_port(
        &self,
        _documents: Arc<dyn Documents>,
        _route: String,
    ) -> Result<Option<File>> {
        Ok(None)
    }
    /// Read a browser module or table, compiling an admitted part if needed.
    async fn browser_file(
        &self,
        _snapshot: Arc<Snapshot>,
        _publications: Arc<dyn Publications>,
        _name: String,
    ) -> Result<Option<Arc<LiveFile>>> {
        Ok(None)
    }
    /// Render a stylesheet and prepare its validator on the native worker.
    async fn stylesheet(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
    ) -> Result<Option<Stylesheet>>;
    /// Verify and spool a generated opaque asset off the HTTP event loop.
    async fn asset(&self, documents: Arc<dyn Documents>, route: String) -> AssetResult;
    /// Recheck and read a reached public asset off the HTTP event loop. An answer without a body
    /// needs no temporary storage.
    async fn authored(
        &self,
        documents: Arc<dyn Documents>,
        path: String,
        head: RequestHead,
    ) -> Result<Option<AuthoredAnswer>>;
    /// Coalesce a page's work and bound admission and duration.
    /// The render and response encoding run on a blocking thread behind eight
    /// server-wide queue tickets. The job fails after ten seconds. A preview that a newer
    /// edit of its page replaced prints no failure.
    async fn preview(&self, job: PreviewJob) -> std::result::Result<PreparedPreview, Rejection>;
    /// Stop admission, end each whole-file pass, and wait for active blocking graph calls.
    async fn stop(&self);
}

/// One bounded scheduler shared by foreground jobs and background generations.
pub struct Workers {
    pub(crate) activity: Option<Arc<dyn WriteActivity>>,
    pub(crate) priority: Arc<Priority>,
    pub(crate) diagnostics: Arc<dyn Diagnostics>,
    pub(crate) workers: Arc<Semaphore>,
    /// One fair permit: queued background renders wait for admission one at a time, in
    /// request order, so a worker freed between two polls cannot reorder them.
    pub(crate) turn: Semaphore,
    /// Eight preview queue tickets server-wide. A page reuses its live ticket, so its
    /// superseded jobs never hold more than one.
    pub(crate) queued: Arc<Semaphore>,
    pub(crate) pages: Mutex<BTreeMap<String, Weak<Page>>>,
    pub(crate) closed: Arc<AtomicBool>,
    parallelism: u32,
    pub(crate) background_jobs: Arc<ActiveJobs>,
}

#[cfg(test)]
#[path = "_tests_/write_activity_tests.rs"]
mod write_activity_tests;

impl Workers {
    /// Observe native jobs even when no sidecar is needed.
    pub fn with_activity(mut self, activity: Option<Arc<dyn WriteActivity>>) -> Self {
        self.activity = activity;
        self
    }
    /// Share whole-request priority with the command's sidecar admission.
    pub fn with_foreground(mut self, shared: Arc<dyn Foreground>) -> Self {
        self.priority = Arc::new(Priority::new(shared));
        self
    }

    /// Create a bounded scheduler without starting threads or jobs.
    pub fn new(parallelism: u32, diagnostics: Arc<dyn Diagnostics>) -> Self {
        let parallelism = parallelism.max(1);
        Self {
            activity: None,
            priority: Arc::new(Priority::default()),
            diagnostics,
            parallelism,
            background_jobs: Arc::new(ActiveJobs::default()),
            workers: Arc::new(Semaphore::new(parallelism as usize)),
            turn: Semaphore::new(1),
            queued: Arc::new(Semaphore::new(8)),
            pages: Mutex::new(BTreeMap::new()),
            closed: Arc::new(AtomicBool::new(false)),
        }
    }
}

#[async_trait]
impl Work for Workers {
    fn parallelism(&self) -> usize {
        self.parallelism as usize
    }
    async fn background(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
        dispatch: Arc<Dispatch>,
    ) -> Result<Vec<Warning>> {
        self.background_render(documents, route, dispatch).await
    }
    async fn generated(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
    ) -> Result<Option<File>> {
        self.file_delivery(move || documents.generated(&route))
            .await
    }
    async fn generated_on_live_port(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
    ) -> Result<Option<File>> {
        self.file_delivery(move || documents.generated_on_live_port(&route))
            .await
    }
    async fn browser_file(
        &self,
        snapshot: Arc<Snapshot>,
        publications: Arc<dyn Publications>,
        name: String,
    ) -> Result<Option<Arc<LiveFile>>> {
        let Some(live) = snapshot.documents.live_views().cloned() else {
            return Ok(None);
        };
        let Some((number, part)) = live.part(&name) else {
            return Ok(live.file(&name));
        };
        let gate = part.admission.clone().lock_owned().await;
        if !part.pending() {
            return Ok(live.file(&name));
        }
        self.file_delivery(move || {
            let _gate = gate;
            if live.compile(number, &part) {
                publications.live_availability(&snapshot)?;
            }
            Ok(live.file(&name))
        })
        .await
    }
    async fn stylesheet(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
    ) -> Result<Option<Stylesheet>> {
        self.file_delivery(move || documents.stylesheet(&route))
            .await
    }
    async fn asset(&self, documents: Arc<dyn Documents>, route: String) -> AssetResult {
        self.asset_delivery(documents, route).await
    }
    async fn authored(
        &self,
        documents: Arc<dyn Documents>,
        path: String,
        head: RequestHead,
    ) -> Result<Option<AuthoredAnswer>> {
        self.authored_delivery(documents, path, head).await
    }
    async fn preview(&self, job: PreviewJob) -> std::result::Result<PreparedPreview, Rejection> {
        self.preview_delivery(job).await
    }
    async fn stop(&self) {
        self.closed.store(true, Ordering::SeqCst);
        self.priority.changed.notify_waiters();
        let _permits = self
            .workers
            .clone()
            .acquire_many_owned(self.parallelism)
            .await;
        self.background_jobs.drain().await;
        self.pages
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clear();
    }
}

#[cfg(test)]
#[path = "_tests_/work/mod.rs"]
mod work_tests;
