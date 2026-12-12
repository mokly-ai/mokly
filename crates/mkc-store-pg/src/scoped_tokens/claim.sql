WITH due AS (
    SELECT g.id
    FROM agent_turn_github_tokens g
    LEFT JOIN agent_turns t ON t.id = g.turn_id
    WHERE (g.retired_at IS NOT NULL
            OR t.id IS NULL
            OR t.revoked_at IS NOT NULL
            OR t.ended_at IS NOT NULL
            OR t.expires_at <= $1)
        AND (g.revoke_due_at IS NULL OR g.revoke_due_at <= $1)
    ORDER BY g.created_at, g.id
    LIMIT $3
    FOR UPDATE OF g SKIP LOCKED
), claimed AS (
    UPDATE agent_turn_github_tokens g
    SET revoke_due_at = $2
    FROM due
    WHERE g.id = due.id
    RETURNING g.id, g.turn_id, g.secret_key_id, g.secret, g.expires_at, g.created_at,
        g.revoke_attempts
)
SELECT * FROM claimed ORDER BY created_at, id
