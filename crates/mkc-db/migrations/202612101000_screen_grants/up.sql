CREATE TABLE screen_grants (
    digest text PRIMARY KEY CHECK (digest ~ '^[0-9a-f]{64}$'),
    agent_branch_id uuid NOT NULL REFERENCES agent_branches(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX screen_grants_expiry ON screen_grants(expires_at);
