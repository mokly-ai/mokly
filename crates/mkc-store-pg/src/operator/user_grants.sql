SELECT g.id AS grant_id, g.role, p.id AS project_id, p.name AS project_name,
       o.id, o.name, o.slug, o.plan
FROM project_grants g
JOIN projects p ON p.id = g.project_id
JOIN organizations o ON o.id = p.organization_id
WHERE g.user_id = $1
ORDER BY g.id
