SELECT p.organization_id, s.project_id, s.agent_branch_id AS branch_id,
       sandbox.id AS sandbox_id, s.id AS session_id
FROM agent_sessions s
JOIN projects p ON p.id = s.project_id
JOIN agent_branch_sandboxes sandbox
    ON sandbox.agent_branch_id = s.agent_branch_id AND sandbox.state = 'running'
JOIN LATERAL (
    SELECT e.created_at, e.sequence
    FROM agent_session_messages m
    JOIN agent_session_events e ON e.session_id = m.session_id AND e.message_id = m.id
    WHERE m.session_id = s.id AND m.turn_id IS NULL AND m.dropped_at IS NULL
    ORDER BY e.sequence LIMIT 1
) waiting ON true
WHERE NOT EXISTS (
    SELECT 1 FROM agent_turns t
    WHERE t.session_id = s.id AND t.ended_at IS NULL AND t.expires_at > $1
)
AND NOT EXISTS (
    SELECT 1 FROM agent_turns t
    JOIN agent_runner_commands c
      ON c.sandbox_id = t.sandbox_id AND c.turn_id = t.id::text
     AND c.command_id = 'turn-' || t.id::text
    WHERE t.session_id = s.id
)
ORDER BY waiting.created_at, s.id, waiting.sequence
