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

LOCK TABLE project_tokens IN ACCESS EXCLUSIVE MODE;
INSERT INTO api_keys (id, project_id, name, prefix, token_hash, scopes, created_at, last_used_at, revoked_at)
SELECT id, project_id, name, prefix, token_hash, ARRAY['publish'], created_at, last_used_at, revoked_at
FROM project_tokens;

DROP TABLE project_tokens;

CREATE VIEW project_tokens AS
SELECT id, project_id, name, prefix, token_hash, created_at, last_used_at,
    CASE
        WHEN expires_at IS NOT NULL OR NOT (scopes @> ARRAY['publish'])
            THEN COALESCE(revoked_at, created_at)
        ELSE revoked_at
    END AS revoked_at
FROM api_keys
WHERE project_id IS NOT NULL;

CREATE FUNCTION write_legacy_project_token() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO api_keys (
            id, project_id, name, prefix, token_hash, scopes, created_at, last_used_at, revoked_at
        )
        VALUES (
            NEW.id, NEW.project_id, NEW.name, NEW.prefix, NEW.token_hash, ARRAY['publish'],
            NEW.created_at, NEW.last_used_at, NEW.revoked_at
        );
    ELSE
        UPDATE api_keys
        SET last_used_at = GREATEST(last_used_at, NEW.last_used_at),
            revoked_at = COALESCE(revoked_at, NEW.revoked_at)
        WHERE id = OLD.id AND project_id = OLD.project_id
            AND expires_at IS NULL AND scopes @> ARRAY['publish'];
        IF NOT FOUND THEN
            RETURN NULL;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER legacy_project_token_write
INSTEAD OF INSERT OR UPDATE ON project_tokens
FOR EACH ROW EXECUTE FUNCTION write_legacy_project_token();
