SELECT s.id, s.project_id, s.agent_branch_id, s.agent, s.starter_id, s.starter_name,
       s.created_at, s.title, s.last_sequence, b.name AS branch,
       (SELECT t.login_id
        FROM agent_turns t
        WHERE t.session_id = s.id
        ORDER BY t.started_at DESC, t.id DESC
        LIMIT 1) AS latest_turn_login_id,
       COALESCE(
           (SELECT CASE WHEN t.stop_cause IS NULL THEN 'running' ELSE 'stopping' END
            FROM agent_turns t
            WHERE t.session_id = s.id AND t.ended_at IS NULL
            ORDER BY t.started_at DESC, t.id DESC
            LIMIT 1),
           CASE WHEN EXISTS (
               SELECT 1 FROM agent_session_messages m
               WHERE m.session_id = s.id AND m.turn_id IS NULL AND m.dropped_at IS NULL
           ) THEN 'waiting' ELSE 'idle' END
       ) AS activity
FROM agent_sessions s
JOIN agent_branches b ON b.id = s.agent_branch_id
WHERE s.project_id = $1
  AND ($2 IS NULL OR s.id = $2)
  AND ($3 IS NULL OR b.name = $3)
  AND ($4 IS NULL OR (s.created_at, s.id) < ($4, $5))
ORDER BY s.created_at DESC, s.id DESC
LIMIT $6
