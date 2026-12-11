CREATE TABLE api_keys (
    id uuid PRIMARY KEY,
    user_id uuid REFERENCES users ON DELETE CASCADE,
    project_id uuid REFERENCES projects ON DELETE CASCADE,
    name text NOT NULL,
    prefix text NOT NULL,
    token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
    scopes text[] NOT NULL,
    project_ids uuid[],
    expires_at timestamptz,
    created_at timestamptz NOT NULL,
    last_used_at timestamptz,
    revoked_at timestamptz,
    CHECK (num_nonnulls(user_id, project_id) = 1),
    CHECK (project_ids IS NULL OR user_id IS NOT NULL)
);
CREATE INDEX api_keys_user ON api_keys (user_id, id);
CREATE INDEX api_keys_project ON api_keys (project_id, id);
CREATE INDEX projects_publish_lookup ON projects (lower(repository COLLATE "C"), config_path);

INSERT INTO api_keys (id, project_id, name, prefix, token_hash, scopes, created_at, last_used_at, revoked_at)
SELECT id, project_id, name, prefix, token_hash, ARRAY['publish'], created_at, last_used_at, revoked_at
FROM project_tokens;

DROP TABLE project_tokens;
