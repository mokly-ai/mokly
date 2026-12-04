//! Watch symbolic branch changes in the checkout's HEAD file.

use std::sync::Arc;
use std::time::Duration;

use mokly_link::machine::StatusBoard;
use tokio::time::{Instant, MissedTickBehavior, interval_at};
use tokio_util::sync::CancellationToken;

use super::checkout::{BranchValue, Checkout, CheckoutReader};
use super::lines::Lines;

const POLL: Duration = Duration::from_secs(2);

pub(super) async fn watch(
    reader: Arc<dyn CheckoutReader>,
    checkout: &Checkout,
    board: &StatusBoard,
    lines: Lines<'_>,
    stop: &CancellationToken,
) {
    let Some(directory) = checkout.config.parent() else {
        return;
    };
    let mut previous_head = checkout.head_contents.clone();
    let mut previous_branch = checkout.branch.clone();
    let mut ticks = interval_at(Instant::now() + POLL, POLL);
    ticks.set_missed_tick_behavior(MissedTickBehavior::Skip);
    while stop.run_until_cancelled(ticks.tick()).await.is_some() {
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
                    if matches!(branch, BranchValue::Invalid(_)) {
                        lines.branch_invalid();
                    }
                    board.set_branch(branch.wire());
                    previous_branch = branch;
                }
            }
            Some(_) => {}
            None => break,
        }
    }
}
