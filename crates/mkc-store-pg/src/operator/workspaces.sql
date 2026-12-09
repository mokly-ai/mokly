SELECT o.id, o.name, o.slug, o.plan, o.created_at,
       (SELECT count(*) FROM memberships m
        WHERE m.organization_id = o.id AND m.user_id IS NOT NULL) AS members,
       (SELECT count(*) FROM projects p WHERE p.organization_id = o.id) AS projects
FROM organizations o
WHERE ($1::text IS NULL OR o.slug ILIKE $1 OR o.name ILIKE $1)
  AND ($2::timestamptz IS NULL OR (o.created_at, o.id) < ($2, $3::uuid))
ORDER BY o.created_at DESC, o.id DESC
LIMIT $4
