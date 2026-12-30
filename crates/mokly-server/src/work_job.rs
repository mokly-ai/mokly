//! The blocking job of one request.
//!
//! A client that disconnects drops the handler of its request, but the job runs to its end. So the
//! job prints its own failure, and a handler prints none.

use std::panic::{AssertUnwindSafe, catch_unwind};

use crate::error::{InternalError, Result, ServerError};

/// Run `work` on a blocking thread and give `print` its failure once, there. A panic in `work` is
/// a failure too. A job that cannot end normally has no such failure, so its request gives
/// `print` the join error. The thread drops `held` after the print. It uses the tracing span and
/// subscriber of the request, so a subscriber of only that request gets the failure too.
pub(crate) async fn run<T: Send + 'static>(
    held: impl Send + 'static,
    print: impl Fn(&ServerError) + Clone + Send + 'static,
    work: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    let parent = tracing::Span::current();
    let dispatch = tracing::dispatcher::get_default(Clone::clone);
    let report = print.clone();
    let job = tokio::task::spawn_blocking(move || {
        let _held = held;
        let run = || {
            let result = caught(work);
            if let Err(error) = &result {
                report(error);
            }
            result
        };
        tracing::dispatcher::with_default(&dispatch, || parent.in_scope(run))
    });
    match job.await {
        Ok(result) => result,
        Err(source) => {
            let error = InternalError::Task { source }.into();
            print(&error);
            Err(error)
        }
    }
}

/// Run `work` here, with a panic in it as a failure.
pub(crate) fn caught<T>(work: impl FnOnce() -> Result<T>) -> Result<T> {
    match catch_unwind(AssertUnwindSafe(work)) {
        Ok(result) => result,
        Err(_) => Err(InternalError::WorkerPanicked.into()),
    }
}
