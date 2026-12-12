ALTER TABLE github_user_identities ADD COLUMN name text;

CREATE TABLE github_user_tokens (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL UNIQUE REFERENCES users ON DELETE CASCADE,
    github_user_id bigint NOT NULL REFERENCES github_user_identities ON DELETE CASCADE,
    secret_key_id text NOT NULL,
    secret bytea NOT NULL,
    saved_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL,
    refused_at timestamptz,
    lease_holder uuid,
    lease_until timestamptz,
    CONSTRAINT github_user_tokens_lease_pair CHECK ((lease_holder IS NULL) = (lease_until IS NULL))
);

CREATE INDEX github_user_tokens_github_user ON github_user_tokens(github_user_id);
CREATE INDEX github_user_tokens_renewal ON github_user_tokens(saved_at) WHERE refused_at IS NULL;
