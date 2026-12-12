DELETE FROM agent_sessions;

CREATE TABLE agent_branches (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name text NOT NULL,
    start_branch text NOT NULL,
    creator_id uuid NOT NULL,
    creator_name text NOT NULL,
    created_at timestamptz NOT NULL,
    UNIQUE (project_id, name),
    UNIQUE (project_id, id)
);

DROP INDEX agent_sessions_branch;
DROP INDEX agent_sessions_running;
ALTER TABLE agent_sessions
    DROP COLUMN branch,
    DROP COLUMN start_commit,
    DROP COLUMN start_publication_id,
    DROP COLUMN ended_at,
    DROP COLUMN end_cause,
    DROP COLUMN ended_by_id,
    DROP COLUMN ended_by_name,
    DROP CONSTRAINT agent_sessions_agent_check,
    ADD COLUMN agent_branch_id uuid NOT NULL,
    ADD COLUMN title text,
    ADD CONSTRAINT agent_sessions_agent_check CHECK (agent = 'claude'),
    ADD CONSTRAINT agent_sessions_agent_branch_fkey
        FOREIGN KEY (project_id, agent_branch_id) REFERENCES agent_branches(project_id, id) ON DELETE CASCADE;
CREATE INDEX agent_sessions_branch ON agent_sessions(agent_branch_id, created_at DESC, id DESC);

ALTER TABLE agent_session_events
    DROP COLUMN end_cause,
    DROP CONSTRAINT agent_session_events_kind_check,
    ALTER COLUMN actor_id SET NOT NULL,
    ALTER COLUMN actor_name SET NOT NULL,
    ADD CONSTRAINT agent_session_events_kind_check CHECK (kind IN ('message', 'stop'));
