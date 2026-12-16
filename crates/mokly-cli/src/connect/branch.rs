//! Watch symbolic branch changes in the checkout's HEAD file.

use std::sync::Arc;
use std::time::Duration;

use tokio_util::sync::CancellationToken;

use super::backoff::Pause;
use super::checkout::{BranchValue, CheckoutReader, LocalCheckout};

const POLL: Duration = Duration::from_secs(2);

/// Publish each branch change after the work tree's HEAD file changes.
pub(crate) async fn watch(
    reader: Arc<dyn CheckoutReader>,
    checkout: &LocalCheckout,
    publish: &(dyn Fn(&BranchValue) + Send + Sync),
    pause: &dyn Pause,
    stop: &CancellationToken,
) {
    let Some(directory) = checkout.config.parent() else {
        return;
    };
    let mut previous_head = checkout.head_contents.clone();
    let mut previous_branch = checkout.branch.clone();
    while stop.run_until_cancelled(pause.wait(POLL)).await.is_some() {
        let reader = reader.clone();
        let head_file = checkout.head_file.clone();
        let directory = directory.to_owned();
        let previous = previous_head.clone();
        let work = tokio::task::spawn_blocking(move || {
            let head = reader.head(&head_file).ok()?;
            if previous.as_ref() == Some(&head) {
                return None;
            }
            let branch = reader.branch(&directory).ok()?;
            Some((head, branch))
        });
        match stop.run_until_cancelled(work).await {
            Some(Ok(Some((head, branch)))) => {
                previous_head = Some(head);
                if branch != previous_branch {
                    publish(&branch);
                    previous_branch = branch;
                }
            }
            Some(_) => {}
            None => break,
        }
    }
}
