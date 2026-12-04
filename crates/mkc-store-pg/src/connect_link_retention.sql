DELETE FROM connect_links WHERE id IN (
    SELECT id FROM connect_links
    WHERE LEAST(replaced_at, ended_at) <= $1
    ORDER BY LEAST(replaced_at, ended_at), id LIMIT $2
)
