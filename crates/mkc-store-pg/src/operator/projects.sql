SELECT p.id, p.name, p.repository, p.visibility,
       (SELECT max(r.created_at) FROM publications r
        WHERE r.project_id = p.id AND r.state = 'ready') AS last_published_at
FROM projects p
WHERE p.organization_id = $1
ORDER BY p.id
