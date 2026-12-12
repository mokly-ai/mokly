SELECT b.id, b.project_id, b.name, b.start_branch, b.creator_id, b.creator_name, b.created_at,
    CASE WHEN s.id IS NULL THEN 0 ELSE b.commits END AS commits,
    EXISTS (
        SELECT 1 FROM github_branches t
        WHERE t.repository_id = r.id AND t.name = b.name AND t.head_sha IS NOT NULL
    ) AS on_github,
    pr.number AS pull_number, pr.open AS pull_open, pr.merged AS pull_merged,
    r.full_name AS repository,
    s.id AS sandbox_id, s.state AS sandbox_state, s.setup AS sandbox_setup,
    k.id AS link_id, k.online AS link_online,
    k.serve_state, k.serve_source, k.serve_version, k.serve_retry_seconds
FROM agent_branches b
LEFT JOIN github_project_repositories l ON l.project_id = b.project_id
LEFT JOIN github_repositories r ON r.id = l.repository_id
LEFT JOIN LATERAL (
    SELECT p.number, p.open, p.merged FROM github_pull_requests p
    WHERE p.repository_id = r.id AND p.head_ref = b.name
      AND p.head_repository_id = r.github_id AND p.base_repository_id = r.github_id
    ORDER BY p.open DESC, (p.open AND p.base_ref = b.start_branch) DESC, p.number DESC
    LIMIT 1
) pr ON true
LEFT JOIN agent_branch_sandboxes s ON s.agent_branch_id = b.id AND s.state <> 'ended'
LEFT JOIN connect_links k ON k.sandbox_id = s.id AND k.replaced_at IS NULL
WHERE b.project_id = $1
  AND ($2 IS NULL OR b.id = $2)
  AND ($3 IS NULL OR (b.created_at, b.id) < ($3, $4))
ORDER BY b.created_at DESC, b.id DESC
LIMIT $5
