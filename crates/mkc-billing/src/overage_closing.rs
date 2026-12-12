//! The closing step of overage report delivery before Stripe cancels a subscription.

use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_overage_delivery::ClosingOverageQueue;

use crate::error::Result;

/// Report delivery of a closing workspace, as its subscription cancellation sees it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ClosingDelivery {
    /// No attempt is in flight and no due report can still get its attempt, so
    /// Stripe can cancel the subscription now.
    Finished {
        /// Reports that Stripe never confirmed; Mokly absorbs them.
        unsent: i64,
    },
    /// An attempt is in flight, or a due report still waits for its attempt.
    Pending,
}

impl ClosingDelivery {
    /// Decide from the queue that remains after the closing drain.
    ///
    /// An attempt in flight always holds the cancellation, because its event
    /// could arrive after the final invoice. A due report holds it only when
    /// `delivering`, because no attempt can reach it otherwise.
    pub(crate) fn after_drain(queue: &ClosingOverageQueue, delivering: bool) -> Self {
        if queue.has_active_attempt || (delivering && queue.has_due_report) {
            Self::Pending
        } else {
            Self::Finished {
                unsent: queue.unsent,
            }
        }
    }
}

/// Close the overage report delivery of a workspace before its subscription is canceled.
#[unimock::unimock(api = OverageClosingMock)]
pub trait OverageClosing: Send + Sync {
    /// Give each due report one attempt when delivery can run, then report
    /// whether the subscription can be canceled.
    fn close_workspace(&self, organization: OrganizationId) -> Result<ClosingDelivery>;
}
