DROP INDEX projects_publish_lookup;

ALTER VIEW project_tokens RENAME TO rollback_project_tokens;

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
SELECT id, project_id, name, prefix, token_hash, created_at, last_used_at, revoked_at
FROM rollback_project_tokens;

DROP VIEW rollback_project_tokens;
DROP FUNCTION write_legacy_project_token();
DROP TABLE api_keys;
