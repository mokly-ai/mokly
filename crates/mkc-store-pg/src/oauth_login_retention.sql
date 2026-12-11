DELETE FROM oauth_logins WHERE id IN (
    SELECT id FROM oauth_logins
    WHERE LEAST(expires_at, refresh_expires_at, revoked_at) <= $1
    ORDER BY LEAST(expires_at, refresh_expires_at, revoked_at), id LIMIT $2
)
