//! Sandbox lifecycle predicate shared by connect socket queries.

/// SQL predicate for the sandbox of the outer `connect_links` row: the sandbox ended when no
/// sandbox record with its ID has not ended. A link of a sandbox ID with no record counts as
/// ended.
pub(crate) fn sandbox_ended() -> &'static str {
    "NOT EXISTS (SELECT 1 FROM agent_branch_sandboxes AS sandbox_record
                 WHERE sandbox_record.id = connect_links.sandbox_id
                   AND sandbox_record.state <> 'ended')"
}
