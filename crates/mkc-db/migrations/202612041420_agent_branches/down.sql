DELETE FROM agent_sessions;

DROP INDEX agent_sessions_branch;
ALTER TABLE agent_sessions
    DROP CONSTRAINT agent_sessions_agent_branch_fkey,
    DROP COLUMN agent_branch_id,
    DROP COLUMN title,
    DROP CONSTRAINT agent_sessions_agent_check,
    ADD COLUMN branch text NOT NULL,
    ADD COLUMN start_commit text NOT NULL CHECK (start_commit ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    ADD COLUMN start_publication_id uuid NOT NULL,
    ADD COLUMN ended_at timestamptz,
    ADD COLUMN end_cause text CHECK (end_cause IN ('member', 'inactive')),
    ADD COLUMN ended_by_id uuid,
    ADD COLUMN ended_by_name text,
    ADD CONSTRAINT agent_sessions_agent_check CHECK (agent IN ('claude', 'codex')),
    ADD CHECK ((ended_at IS NULL) = (end_cause IS NULL)),
    ADD CHECK ((ended_by_id IS NOT NULL) = (end_cause IS NOT DISTINCT FROM 'member')),
    ADD CHECK ((ended_by_id IS NULL) = (ended_by_name IS NULL));
CREATE INDEX agent_sessions_branch ON agent_sessions(project_id, branch, created_at DESC, id DESC);
CREATE INDEX agent_sessions_running ON agent_sessions(project_id) WHERE ended_at IS NULL;
DROP TABLE agent_branches;

ALTER TABLE agent_session_events
    DROP CONSTRAINT agent_session_events_kind_check,
    ALTER COLUMN actor_id DROP NOT NULL,
    ALTER COLUMN actor_name DROP NOT NULL,
    ADD COLUMN end_cause text CHECK (end_cause IN ('member', 'inactive')),
    ADD CONSTRAINT agent_session_events_kind_check CHECK (kind IN ('message', 'stop', 'end')),
    ADD CHECK ((kind = 'end') = (end_cause IS NOT NULL)),
    ADD CHECK ((actor_id IS NOT NULL) = (end_cause IS DISTINCT FROM 'inactive'));
