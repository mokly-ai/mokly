//! File delivery shares foreground admission and drains with normal render work.
//!
//! Each job prints its own failure through [`work_job::run`], so a caller prints nothing more.

use std::future::{Future, ready};
use std::sync::Arc;
use std::sync::atomic::Ordering;

use crate::asset_streams::{AssetResult, SharedAsset};
use crate::backend::Documents;
use crate::error::{Result, ServerError};
use crate::work::Workers;
use crate::work_job;

impl Workers {
    /// Admit one foreground file read, including its validation, to a blocking worker.
    pub(crate) async fn file_delivery<T: Send + 'static>(
        &self,
        read: impl FnOnce() -> Result<Option<T>> + Send + 'static,
    ) -> Result<Option<T>> {
        self.prepared_file_delivery(ready(Ok(Some(read)))).await
    }

    /// Check public membership off the event loop and wait for the route before a worker.
    pub(crate) async fn authored_delivery(
        &self,
        documents: Arc<dyn Documents>,
        path: String,
    ) -> Result<Option<SharedAsset>> {
        let print = self.printer();
        self.prepared_file_delivery(async move {
            let request = work_job::run((), print, move || Ok(documents.authored_request(path)));
            match request.await? {
                Some(request) => Ok(Some(request.admit().await)),
                None => Ok(None),
            }
        })
        .await
    }

    /// Deliver one asset. The request that runs a capture prints its failure, so the other
    /// requests that share the capture print nothing.
    pub(crate) async fn asset_delivery(
        &self,
        documents: Arc<dyn Documents>,
        route: String,
    ) -> AssetResult {
        let print = self.printer();
        let captured = self
            .prepared_file_delivery(async move {
                let request = documents.asset_request(&route);
                Ok(Some(move || Ok(Some(request.capture(&print)))))
            })
            .await;
        match captured {
            Ok(Some(result)) => result,
            Ok(None) => Ok(None),
            Err(error) => Err(Arc::new(error)),
        }
    }

    /// Admit the read that `prepare` gives. A failure of `prepare` has printed already.
    async fn prepared_file_delivery<T, Read>(
        &self,
        prepare: impl Future<Output = Result<Option<Read>>> + Send,
    ) -> Result<Option<T>>
    where
        T: Send + 'static,
        Read: FnOnce() -> Result<Option<T>> + Send + 'static,
    {
        let activity = self.activity.as_ref().map(|activity| activity.enter());
        let guard = self.priority.enter(true);
        if self.closed.load(Ordering::SeqCst) {
            return Ok(None);
        }
        let Some(read) = prepare.await? else {
            return Ok(None);
        };
        let Ok(permit) = self.workers.clone().acquire_owned().await else {
            return Ok(None);
        };
        if self.closed.load(Ordering::SeqCst) {
            return Ok(None);
        }
        work_job::run((permit, guard, activity), self.printer(), read).await
    }

    fn printer(&self) -> impl Fn(&ServerError) + Clone + Send + 'static {
        let diagnostics = self.diagnostics.clone();
        move |error| diagnostics.failed(error)
    }
}
