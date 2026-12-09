SELECT b.id, b.project_id, b.branch, b.pull_request, b.head_sha, b.state, b.created_at
FROM builds b
JOIN projects p ON p.id = b.project_id
WHERE p.organization_id = $1
ORDER BY b.created_at DESC, b.id DESC
LIMIT $2
