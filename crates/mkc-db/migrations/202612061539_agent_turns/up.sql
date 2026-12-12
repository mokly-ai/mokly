CREATE TABLE agent_turns (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    login_id text NOT NULL CHECK (login_id <> ''),
    token_digest text NOT NULL CHECK (token_digest <> ''),
    started_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > started_at),
    revoked_at timestamptz,
    ended_at timestamptz
);

CREATE INDEX agent_turns_session ON agent_turns(session_id);
