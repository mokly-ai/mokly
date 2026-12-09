//! The revoke loop of the turns' scoped GitHub tokens beside the API workers.

use std::sync::Arc;
use std::time::Duration;

use crate::check_runtime::CheckClock;
use crate::polling_loop::{PollingLoop, WorkerPass};

/// The name of the revoke loop in its error log.
const NAME: &str = "scoped GitHub token revoke";

/// The loop that revokes the scoped tokens that the turns no longer need:
/// a pass of `revoker` after each `pause` on `clock`, through the shared
/// polling loop.
///
/// Without a revoker the loop waits forever, so that it never stops the
/// server.
pub(crate) fn compose(
    revoker: Option<Arc<dyn WorkerPass>>,
    clock: Arc<dyn CheckClock>,
    pause: Duration,
) -> PollingLoop {
    PollingLoop {
        pass: revoker,
        clock,
        pause,
        name: NAME,
    }
}
