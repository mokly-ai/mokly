//! Sandbox lifecycle predicate shared by connect socket queries.

/// SQL predicate for the sandbox of the outer `connect_links` row.
/// Replace this body with the sandbox record check when the agents panel adds it.
pub(crate) fn sandbox_ended() -> &'static str {
    "EXISTS (SELECT 1 FROM connect_links AS current_link
             WHERE current_link.sandbox_id = connect_links.sandbox_id
               AND current_link.replaced_at IS NULL
               AND current_link.ended_at IS NOT NULL)"
}
