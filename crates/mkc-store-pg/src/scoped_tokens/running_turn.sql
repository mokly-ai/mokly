SELECT t.id, b.project_id, t.github_grant_id,
    k.id AS kept_id, k.secret_key_id AS kept_secret_key_id, k.secret AS kept_secret,
    k.user_token_digest AS kept_user_token_digest, k.expires_at AS kept_expires_at
FROM agent_turns t
JOIN agent_sessions s ON s.id = t.session_id
JOIN agent_branches b ON b.project_id = s.project_id AND b.id = s.agent_branch_id
LEFT JOIN agent_turn_github_tokens k
    ON k.turn_id = t.id AND k.retired_at IS NULL AND k.closed_at IS NULL
WHERE t.token_digest = $1
    AND t.revoked_at IS NULL AND t.ended_at IS NULL AND t.expires_at > $2
