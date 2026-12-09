SELECT r.id, r.project_id, r.branch, r.pull_request, r.head_sha, r.state, r.created_at
FROM projects p
CROSS JOIN LATERAL (
    SELECT id, project_id, branch, pull_request, head_sha, state, created_at
    FROM publications
    WHERE project_id = p.id
    ORDER BY created_at DESC, id DESC
    LIMIT $2
) r
WHERE p.organization_id = $1
ORDER BY r.created_at DESC, r.id DESC
LIMIT $2
