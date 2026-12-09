SELECT o.id, o.name, o.slug, o.plan, m.role
FROM memberships m
JOIN organizations o ON o.id = m.organization_id
WHERE m.user_id = $1
ORDER BY o.created_at, o.id
