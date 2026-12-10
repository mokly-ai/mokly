//! Persistence used by the runner receipt projector.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::error::Result;

/// The stored JSON representation of a receipt from the runner receiver.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RunnerReceiptJson(pub String);

/// One position in a runner's durable receipt history.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RunnerReceipt {
    /// The database identity of the receipt.
    pub id: i64,
    /// The original structured receipt serialized by the receiver.
    pub json: RunnerReceiptJson,
}

/// A locked projector position and the sandbox that owns the runner.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ReceiptCursor {
    /// Last projected receipt, or zero before the first receipt.
    pub receipt_id: i64,
    /// The runner's sandbox record.
    pub sandbox_id: Uuid,
    /// Agent branch of the sandbox.
    pub branch_id: Uuid,
    /// Project of the sandbox.
    pub project_id: ProjectId,
}

/// The parent and owner of a runner's stream-local child thread.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RunnerChildThread {
    /// The runner stream that announced the thread.
    pub stream_id: String,
    /// The child thread in that stream.
    pub thread_id: String,
    /// The immediate parent thread in the runner.
    pub parent_thread: String,
    /// The Mokly session that owns the parent chain.
    pub session_id: Uuid,
    /// The main turn of the session that owns the parent chain.
    pub session_turn_id: Uuid,
}

/// A turn of the runner's sandbox, regardless of token expiry.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ProjectionTurn {
    /// The turn ID.
    pub id: Uuid,
    /// Owning session.
    pub session_id: Uuid,
    /// Whether the turn has an end in the session log.
    pub ended: bool,
}

/// Runner receipt processing queries inside the caller's transaction.
#[unimock::unimock(api = AgentReceiptProjectionMock)]
pub trait AgentReceiptProjection {
    /// List the runner IDs that have receipts beyond their cursor.
    fn runners_with_pending_receipts(&mut self) -> Result<Vec<Vec<u8>>>;
    /// Lock the runner's sandbox and cursor, skipping a claim another transaction holds.
    fn claim_runner_receipt_cursor(&mut self, runner: &[u8]) -> Result<Option<ReceiptCursor>>;
    /// Read the next receipts in identity order.
    fn runner_receipts_after(
        &mut self,
        runner: &[u8],
        after: i64,
        limit: i64,
    ) -> Result<Vec<RunnerReceipt>>;
    /// Advance a claimed cursor.
    fn advance_runner_receipt_cursor(&mut self, runner: &[u8], receipt: i64) -> Result<()>;
    /// Read the IDs of a branch's sessions.
    fn agent_branch_session_ids(&mut self, branch: Uuid) -> Result<Vec<Uuid>>;
    /// Read the child threads that this runner announced.
    fn runner_child_threads(&mut self, runner: &[u8]) -> Result<Vec<RunnerChildThread>>;
    /// Store a child thread in this runner's stream.
    fn insert_runner_child_thread(
        &mut self,
        runner: &[u8],
        child: &RunnerChildThread,
    ) -> Result<()>;
    /// Delete commands named by a receipt in queue row order.
    fn delete_projected_runner_commands(
        &mut self,
        sandbox: Uuid,
        ended_turns: &[String],
        refused_commands: &[String],
    ) -> Result<()>;
    /// Lock the batch's turns of this sandbox in ID order.
    fn lock_agent_projection_turns(
        &mut self,
        sandbox: Uuid,
        turns: &[Uuid],
    ) -> Result<Vec<ProjectionTurn>>;
    /// Set the count when the caller holds the current sandbox of the branch.
    fn set_agent_branch_commits(
        &mut self,
        branch: Uuid,
        sandbox: Uuid,
        commits: i64,
    ) -> Result<bool>;
    /// Return the unused messages to the waiting set, or drop them at the given time.
    fn release_unused_agent_messages(
        &mut self,
        session: Uuid,
        turn: Uuid,
        consumed: &[Uuid],
        dropped_at: Option<DateTime<Utc>>,
    ) -> Result<usize>;
    /// Return a refused message to the waiting set if it still belongs to this turn.
    /// An ended turn that was stopped or lost cannot return its messages.
    fn wait_again_agent_message(
        &mut self,
        session: Uuid,
        message: Uuid,
        turn: Uuid,
    ) -> Result<bool>;
}
