//! Store transactions on a blocking thread, off the async reactor.

use std::sync::Arc;

use mkc_store_interface::store::{Callback, Queries, Store};

use crate::error::{ErrorOptionExt, ErrorResultExt, Result};

/// The result of the query work inside a transaction.
pub(crate) type QueryResult<T> = mkc_store_interface::error::Result<T>;

/// How a transaction runs.
#[derive(Clone, Copy)]
enum Mode {
    /// Serializable, with the store's retries of serialization failures.
    Write,
    /// Read committed and read only.
    Read,
}

/// Run `work` in one serializable transaction and return the value of the attempt that
/// commits. The store may run `work` again after a serialization failure.
pub(crate) async fn write<T, W>(store: &Arc<dyn Store>, context: &'static str, work: W) -> Result<T>
where
    T: Send + 'static,
    W: FnMut(&mut dyn Queries) -> QueryResult<T> + Send + 'static,
{
    run(store, context, Mode::Write, work).await
}

/// Run `work` in one read-only transaction and return its value.
pub(crate) async fn read<T, W>(store: &Arc<dyn Store>, context: &'static str, work: W) -> Result<T>
where
    T: Send + 'static,
    W: FnMut(&mut dyn Queries) -> QueryResult<T> + Send + 'static,
{
    run(store, context, Mode::Read, work).await
}

async fn run<T, W>(store: &Arc<dyn Store>, context: &'static str, mode: Mode, work: W) -> Result<T>
where
    T: Send + 'static,
    W: FnMut(&mut dyn Queries) -> QueryResult<T> + Send + 'static,
{
    let store = store.clone();
    tokio::task::spawn_blocking(move || blocking(store.as_ref(), context, mode, work))
        .await
        .context("join a sandbox store call")?
}

fn blocking<T, W>(store: &dyn Store, context: &'static str, mode: Mode, mut work: W) -> Result<T>
where
    W: FnMut(&mut dyn Queries) -> QueryResult<T>,
{
    let mut output = None;
    {
        let mut callback = Callback(&mut |queries| {
            output = Some(work(queries)?);
            Ok(())
        });
        match mode {
            Mode::Write => store.transaction(&mut callback),
            Mode::Read => store.read(&mut callback),
        }
        .context(context)?;
    }
    output.ok_or_internal(context)
}
