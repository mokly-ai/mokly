//! Run the synchronous store calls of the gateway's stores on the blocking pool.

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

/// Run one transaction on Tokio's blocking pool.
///
/// The store can run `work` again after a serialization conflict.
/// `operation` names the transaction in the error of a failed join.
pub(super) async fn transaction<F>(
    store: Arc<dyn Store>,
    operation: &'static str,
    mut work: F,
) -> Result<()>
where
    F: FnMut(&mut dyn Queries) -> Result<()> + Send + 'static,
{
    tokio::task::spawn_blocking(move || store.transaction(&mut Callback(&mut work)))
        .await
        .context(operation)
        .and_then(|result| result)
}
