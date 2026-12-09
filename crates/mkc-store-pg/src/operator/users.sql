SELECT u.id, u.email, u.created_at, u.last_active_on, i.account_name AS github_login,
       (SELECT count(*) FROM memberships m WHERE m.user_id = u.id) AS workspaces
FROM users u
LEFT JOIN integrations i ON i.subject_kind = 'user' AND i.subject_id = u.id
WHERE ($1::text IS NULL OR u.email ILIKE $1)
  AND ($2::timestamptz IS NULL OR (u.created_at, u.id) < ($2, $3::uuid))
ORDER BY u.created_at DESC, u.id DESC
LIMIT $4
