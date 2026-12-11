DROP INDEX projects_publish_lookup;

CREATE TABLE project_tokens (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects ON DELETE CASCADE,
    name text NOT NULL,
    prefix text NOT NULL,
    token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
    created_at timestamptz NOT NULL,
    last_used_at timestamptz,
    revoked_at timestamptz
);

INSERT INTO project_tokens (id, project_id, name, prefix, token_hash, created_at, last_used_at, revoked_at)
SELECT id, project_id, name, prefix, token_hash, created_at, last_used_at,
    CASE
        WHEN expires_at IS NOT NULL OR NOT ('publish' = ANY(scopes))
            THEN COALESCE(revoked_at, CURRENT_TIMESTAMP)
        ELSE revoked_at
    END
FROM api_keys
WHERE project_id IS NOT NULL;

DROP TABLE api_keys;
