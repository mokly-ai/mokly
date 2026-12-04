DELETE FROM connect_replicas WHERE id IN (
    SELECT id FROM connect_replicas
    WHERE heartbeat_at <= $1 AND NOT EXISTS (
        SELECT 1 FROM connect_links WHERE connect_links.replica_id = connect_replicas.id
    )
    ORDER BY heartbeat_at, id LIMIT $2
)
