//! Run the synchronous store calls and the CPU-bound reads of the gateway's
//! stores and hooks on the blocking pool.

use std::sync::Arc;

use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::store::{Callback, Queries, Store};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/model_gateway/blocking] missing store operation result")]
struct MissingResult;

/// Run one read on Tokio's blocking pool and return its value.
///
/// `operation` names the read in the error of a failed join.
pub(super) async fn read<T, F>(store: Arc<dyn Store>, operation: &'static str, work: F) -> Result<T>
where
    T: Send + 'static,
    F: FnOnce(&mut dyn Queries) -> Result<T> + Send + 'static,
{
    tokio::task::spawn_blocking(move || {
        let mut output = None;
        let mut work = Some(work);
        let mut callback = Callback(&mut |queries| {
            let work = work.take().ok_or_else(|| Error::internal(MissingResult))?;
            output = Some(work(queries)?);
            Ok(())
        });
        store.read(&mut callback)?;
        output.ok_or_else(|| Error::internal(MissingResult))
    })
    .await
    .context(operation)
    .and_then(|result| result)
}

/// Run CPU-bound work, such as the read of a large request body, on Tokio's
/// blocking pool and return its value.
///
/// `operation` names the work in the error of a failed join.
pub(super) async fn compute<T, F>(operation: &'static str, work: F) -> Result<T>
where
    T: Send + 'static,
    F: FnOnce() -> T + Send + 'static,
{
    tokio::task::spawn_blocking(work).await.context(operation)
}

/// Run one transaction on Tokio's blocking pool and return its value.
///
/// The store can run `work` again after a serialization conflict; the value
/// is that of the attempt that committed. `operation` names the transaction
/// in the error of a failed join.
pub(super) async fn transaction<T, F>(
    store: Arc<dyn Store>,
    operation: &'static str,
    work: F,
) -> Result<T>
where
    T: Send + 'static,
    F: FnMut(&mut dyn Queries) -> Result<T> + Send + 'static,
{
    tokio::task::spawn_blocking(move || transact(store.as_ref(), work))
        .await
        .context(operation)
        .and_then(|result| result)
}

/// Run one transaction on the calling thread and return its value.
///
/// Call it only where blocking is allowed: on the blocking pool, or outside
/// any runtime.
pub(super) fn transact<T, F>(store: &dyn Store, mut work: F) -> Result<T>
where
    F: FnMut(&mut dyn Queries) -> Result<T>,
{
    let mut output = None;
    store.transaction(&mut Callback(&mut |queries| {
        output = Some(work(queries)?);
        Ok(())
    }))?;
    output.ok_or_else(|| Error::internal(MissingResult))
}
