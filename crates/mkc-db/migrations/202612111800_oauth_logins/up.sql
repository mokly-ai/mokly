CREATE TABLE oauth_logins (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_id text NOT NULL,
    scopes text[] NOT NULL,
    device_label text,
    created_at timestamptz NOT NULL,
    last_used_at timestamptz,
    idle_expires_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);

CREATE INDEX oauth_logins_user_idx ON oauth_logins (user_id, id);
CREATE INDEX oauth_logins_end_idx
    ON oauth_logins (LEAST(expires_at, idle_expires_at, revoked_at), id);

CREATE TABLE oauth_codes (
    code_hash text PRIMARY KEY,
    login_id uuid NOT NULL REFERENCES oauth_logins (id) ON DELETE CASCADE UNIQUE,
    redirect_uri text NOT NULL,
    challenge text NOT NULL,
    expires_at timestamptz NOT NULL,
    used_at timestamptz
);

CREATE INDEX oauth_codes_expiry_idx ON oauth_codes (expires_at, code_hash);

CREATE TABLE oauth_token_pairs (
    access_hash text PRIMARY KEY,
    refresh_hash text NOT NULL UNIQUE,
    login_id uuid NOT NULL REFERENCES oauth_logins (id) ON DELETE CASCADE,
    access_expires_at timestamptz NOT NULL,
    refreshed_at timestamptz
);

CREATE INDEX oauth_token_pairs_login_idx ON oauth_token_pairs (login_id);
