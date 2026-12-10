SELECT s.id, s.project_id, s.agent_branch_id, s.state, p.organization_id,
    (s.state = 'starting' OR running.session_id IS NOT NULL OR waiting.session_id IS NOT NULL) AS busy,
    GREATEST(s.unpaused_at, s.reader_at, newest_event.at, newest_turn_end.at) AS idle_since,
    COALESCE(running.session_id, waiting.session_id, s.trigger_session_id) AS session_id
FROM agent_branch_sandboxes s
JOIN projects p ON p.id = s.project_id
LEFT JOIN LATERAL (
    SELECT t.session_id FROM agent_sessions session
    JOIN agent_turns t ON t.session_id = session.id
    WHERE session.agent_branch_id = s.agent_branch_id
      AND t.ended_at IS NULL AND t.expires_at > $1
    ORDER BY t.started_at DESC, t.id DESC
    LIMIT 1
) running ON true
LEFT JOIN LATERAL (
    SELECT session.id AS session_id FROM agent_sessions session
    JOIN agent_session_messages m ON m.session_id = session.id
    JOIN agent_session_events e ON e.session_id = session.id AND e.message_id = m.id
    WHERE session.agent_branch_id = s.agent_branch_id
      AND m.turn_id IS NULL AND m.dropped_at IS NULL
    ORDER BY e.created_at, session.id, e.sequence
    LIMIT 1
) waiting ON true
LEFT JOIN LATERAL (
    SELECT MAX(e.created_at) AS at FROM agent_sessions session
    JOIN agent_session_events e
      ON e.session_id = session.id AND e.sequence = session.last_sequence
    WHERE session.agent_branch_id = s.agent_branch_id
) newest_event ON true
LEFT JOIN LATERAL (
    SELECT MAX(t.ended_at) AS at FROM agent_sessions session
    JOIN agent_turns t ON t.session_id = session.id
    WHERE session.agent_branch_id = s.agent_branch_id
) newest_turn_end ON true
WHERE s.state IN ('starting', 'running')
