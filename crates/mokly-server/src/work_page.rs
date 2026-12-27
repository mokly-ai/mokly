//! A page's replaceable preview queue retains one admission ticket.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Weak};
use std::time::Duration;

use mokly_model::data::Props;
use mokly_model::instance_edits::InstanceEdits;
use tokio::sync::{Notify, OwnedSemaphorePermit, Semaphore};

use crate::backend::Documents;
use crate::error::{Result, ServerError};
use crate::preview::{PreparedPreview, PreviewStore};
use crate::render_request::Rejection;
use crate::work::{PreviewJob, Workers};
use crate::work_job;

/// Replace queued edits without consuming another global queue ticket.
pub(crate) struct Page {
    /// Serialize one page's active preview.
    pub(crate) gate: Arc<Semaphore>,
    /// Most recent admitted edit.
    pub(crate) next: AtomicU64,
    /// Wake an edit when a newer edit replaces it.
    pub(crate) changed: Notify,
    /// All queued replacements share this admission slot.
    pub(crate) queued: Mutex<Weak<OwnedSemaphorePermit>>,
}

impl Default for Page {
    fn default() -> Self {
        Self {
            gate: Arc::new(Semaphore::new(1)),
            next: AtomicU64::new(0),
            changed: Notify::new(),
            queued: Mutex::new(Weak::new()),
        }
    }
}

struct PreviewRender {
    documents: Arc<dyn Documents>,
    route: String,
    props: Props,
    instances: InstanceEdits,
    revision: u64,
    previews: Arc<dyn PreviewStore>,
}

impl PreviewRender {
    /// Consume the render inputs while the blocking thread holds its reservations.
    fn run(self) -> Result<PreparedPreview> {
        let preview = self
            .documents
            .preview(&self.route, &self.props, &self.instances)?;
        self.previews.prepare(preview, &self.props, self.revision)
    }
}

impl Workers {
    /// Schedule one temporary render under its page's edit sequence.
    pub(crate) async fn preview_delivery(
        &self,
        job: PreviewJob,
    ) -> std::result::Result<PreparedPreview, Rejection> {
        let PreviewJob {
            documents,
            page_id,
            route,
            props,
            instances,
            revision,
            lease,
            previews,
        } = job;
        if !lease.valid() {
            return Err(Rejection::StaleRevision);
        }
        if self.closed.load(Ordering::SeqCst) {
            return Err(Rejection::Capacity);
        }
        let page = {
            let mut pages = self.pages.lock().unwrap_or_else(|error| error.into_inner());
            pages.retain(|_, page| page.strong_count() > 0);
            if let Some(page) = pages.get(&page_id).and_then(Weak::upgrade) {
                page
            } else {
                let page = Arc::new(Page::default());
                pages.insert(page_id, Arc::downgrade(&page));
                page
            }
        };
        let sequence = page.next.fetch_add(1, Ordering::SeqCst) + 1;
        page.changed.notify_waiters();
        let notified = page.changed.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        let print = {
            let diagnostics = self.diagnostics.clone();
            let page = page.clone();
            let reported = Arc::new(AtomicBool::new(false));
            move |error: &ServerError| {
                let current = page.next.load(Ordering::SeqCst) == sequence;
                if current
                    && !matches!(error, ServerError::PreviewCapacity)
                    && !reported.swap(true, Ordering::SeqCst)
                {
                    diagnostics.failed(error);
                }
            }
        };
        let deadline = print.clone();
        let job = async {
            let activity = self.activity.as_ref().map(|activity| activity.enter());
            let guard = self.priority.enter(true);
            let (page_permit, permit) = {
                let _queued = {
                    let mut pending = page
                        .queued
                        .lock()
                        .unwrap_or_else(|error| error.into_inner());
                    if let Some(ticket) = pending.upgrade() {
                        ticket
                    } else {
                        let ticket = match self.queued.clone().try_acquire_owned() {
                            Ok(ticket) => Arc::new(ticket),
                            Err(_) => return Err(Rejection::Capacity),
                        };
                        *pending = Arc::downgrade(&ticket);
                        ticket
                    }
                };
                let page_permit = match page.gate.clone().acquire_owned().await {
                    Ok(permit) => permit,
                    Err(_) => return Err(Rejection::Capacity),
                };
                let permit = match self.workers.clone().acquire_owned().await {
                    Ok(permit) => permit,
                    Err(_) => return Err(Rejection::Capacity),
                };
                (page_permit, permit)
            };
            if self.closed.load(Ordering::SeqCst)
                || !lease.valid()
                || page.next.load(Ordering::SeqCst) != sequence
            {
                return Err(Rejection::StaleRevision);
            }
            let render = PreviewRender {
                documents,
                route,
                props,
                instances,
                revision,
                previews,
            };
            let held = (page_permit, permit, page.clone(), guard, activity);
            match work_job::run(held, print, move || render.run()).await {
                Ok(result) => Ok(result),
                Err(ServerError::PreviewCapacity) => Err(Rejection::Capacity),
                Err(_) => Err(Rejection::RenderFailed),
            }
        };
        tokio::select! {
            result = tokio::time::timeout(Duration::from_secs(10), job) => match result {
                Ok(result) => result,
                Err(_) => { deadline(&ServerError::Deadline); Err(Rejection::RenderFailed) },
            },
            _ = &mut notified => Err(Rejection::StaleRevision),
        }
    }
}
