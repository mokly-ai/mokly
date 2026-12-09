//! Unpaused periods of branch sandboxes and the charge mark of the meter.
//!
//! Each start or resume of a record opens one interval, and each pause or end closes it. The
//! provider pauses a sandbox on its own at the timeout end of its interval, so an interval ends
//! no later than that end, and a renewal after it closes the interval there and opens a new one.
//! The meter charges the time from an interval's charge mark and moves the mark in the same
//! transaction.

use chrono::{DateTime, Utc};
use mkc_domain::ids::OrganizationId;
use uuid::Uuid;

use crate::error::Result;

/// One unpaused period of a sandbox record, with its charge mark.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SandboxInterval {
    /// The interval ID.
    pub id: Uuid,
    /// The sandbox record.
    pub sandbox_id: Uuid,
    /// The workspace whose pool pays for the time.
    pub workspace: OrganizationId,
    /// The agent branch of the record.
    pub agent_branch_id: Uuid,
    /// The start or resume that opened the interval.
    pub started_at: DateTime<Utc>,
    /// The pause or end that closed the interval, absent while it is open.
    pub ended_at: Option<DateTime<Utc>>,
    /// The end of the charged time. It starts at `started_at`.
    pub charged_until: DateTime<Utc>,
    /// The time at which the provider pauses the sandbox unless its timeout is renewed again: the
    /// later of the record's newest renewal and `started_at`, plus
    /// [`PROVIDER_TIMEOUT_SECONDS`](crate::agent_sandboxes::PROVIDER_TIMEOUT_SECONDS). No time of
    /// the interval after it is charged.
    pub timeout_end: DateTime<Utc>,
}

/// Interval queries of the meter.
#[unimock::unimock(api = AgentSandboxIntervalsMock)]
pub trait AgentSandboxIntervals {
    /// List up to `limit` intervals with time to charge at `now`, oldest charge mark first: an
    /// open interval whose mark is at least one second before the earlier of `now` and its
    /// timeout end, or a closed interval whose mark is before its end.
    fn due_agent_sandbox_intervals(
        &mut self,
        now: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<SandboxInterval>>;
    /// Lock and read one interval.
    fn lock_agent_sandbox_interval(&mut self, id: Uuid) -> Result<Option<SandboxInterval>>;
    /// Move the charge mark of an interval forward to `until`. Return false, and move nothing,
    /// when the mark is already at or after `until`, or when `until` is after the interval's end.
    fn move_agent_sandbox_interval_charge(
        &mut self,
        id: Uuid,
        until: DateTime<Utc>,
    ) -> Result<bool>;
}
