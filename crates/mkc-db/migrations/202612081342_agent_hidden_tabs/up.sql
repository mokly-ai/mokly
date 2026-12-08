CREATE TABLE agent_hidden_tabs (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id uuid NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    hidden_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, session_id)
);

CREATE INDEX agent_hidden_tabs_session ON agent_hidden_tabs(session_id);
