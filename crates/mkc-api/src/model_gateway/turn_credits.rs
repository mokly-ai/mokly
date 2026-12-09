//! The rule that a turn on Mokly credits goes on only while its credits last.
//!
//! The gateway's revocation store and the API's Git credential route both
//! apply this one rule, so a turn whose credits are spent gets no further
//! request on either.

use chrono::{DateTime, Utc};
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

const CHECK_CREDITS: &str = "check Mokly credits of the turn";

/// Whether the credits of the turn `turn`, whose token names `login_id`,
/// allow a request at `at`.
///
/// A turn on Mokly's own login needs Mokly credits of its workspace and its
/// starter, and an unknown turn on that login gets none. A turn on any other
/// login uses no Mokly credits, so they always allow it.
pub(super) fn credits_allow_turn(
    queries: &mut dyn Queries,
    entitlements: &dyn Entitlements,
    turn: Uuid,
    login_id: &str,
    at: DateTime<Utc>,
) -> Result<bool> {
    if login_id != MOKLY_CLAUDE_LOGIN_ID {
        return Ok(true);
    }
    let Some(payer) = queries.agent_turn_payer(turn)? else {
        return Ok(false);
    };
    entitlements
        .mokly_credits_available(queries, payer.workspace, payer.starter, at)
        .context(CHECK_CREDITS)
}
