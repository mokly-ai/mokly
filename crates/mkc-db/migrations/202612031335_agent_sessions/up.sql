CREATE TABLE agent_sessions (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    branch text NOT NULL,
    start_commit text NOT NULL CHECK (start_commit ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    start_publication_id uuid NOT NULL,
    agent text NOT NULL CHECK (agent IN ('claude', 'codex')),
    starter_id uuid NOT NULL,
    starter_name text NOT NULL,
    created_at timestamptz NOT NULL,
    ended_at timestamptz,
    end_cause text CHECK (end_cause IN ('member', 'inactive')),
    ended_by_id uuid,
    ended_by_name text,
    last_sequence bigint NOT NULL DEFAULT 0 CHECK (last_sequence BETWEEN 0 AND 9007199254740991),
    runner_id bytea UNIQUE,
    CHECK ((ended_at IS NULL) = (end_cause IS NULL)),
    CHECK ((ended_by_id IS NOT NULL) = (end_cause IS NOT DISTINCT FROM 'member')),
    CHECK ((ended_by_id IS NULL) = (ended_by_name IS NULL))
);

CREATE INDEX agent_sessions_branch ON agent_sessions(project_id, branch, created_at DESC, id DESC);
CREATE INDEX agent_sessions_running ON agent_sessions(project_id) WHERE ended_at IS NULL;

CREATE TABLE agent_session_messages (
    session_id uuid NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    body bytea NOT NULL,
    PRIMARY KEY (session_id, id)
);

CREATE TABLE agent_session_events (
    session_id uuid NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    sequence bigint NOT NULL CHECK (sequence BETWEEN 1 AND 9007199254740991),
    created_at timestamptz NOT NULL,
    kind text NOT NULL CHECK (kind IN ('message', 'stop', 'end')),
    actor_id uuid,
    actor_name text,
    message_id uuid,
    end_cause text CHECK (end_cause IN ('member', 'inactive')),
    PRIMARY KEY (session_id, sequence),
    UNIQUE (session_id, message_id),
    FOREIGN KEY (session_id, message_id) REFERENCES agent_session_messages(session_id, id),
    CHECK ((kind = 'message') = (message_id IS NOT NULL)),
    CHECK ((kind = 'end') = (end_cause IS NOT NULL)),
    CHECK ((actor_id IS NOT NULL) = (end_cause IS DISTINCT FROM 'inactive')),
    CHECK ((actor_id IS NULL) = (actor_name IS NULL))
);
