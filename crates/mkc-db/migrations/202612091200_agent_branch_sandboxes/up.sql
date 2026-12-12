CREATE TABLE agent_branch_sandboxes (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL,
    agent_branch_id uuid NOT NULL,
    state text NOT NULL CHECK (state IN ('starting', 'running', 'paused', 'ended')),
    setup text NOT NULL CHECK (setup IN ('cloning', 'starting-screens', 'installing', 'done')),
    restart boolean NOT NULL,
    trigger_session_id uuid NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    operation_id uuid NOT NULL,
    provider_ref text CHECK (provider_ref <> ''),
    created_at timestamptz NOT NULL,
    unpaused_at timestamptz,
    reader_at timestamptz,
    renewed_at timestamptz,
    ended_at timestamptz,
    end_cause text CHECK (end_cause IN (
        'lost', 'start-branch-missing', 'clone-failed', 'start-failed', 'no-repository',
        'repository-not-selected', 'installation-missing', 'installation-suspended',
        'installation-disconnected', 'installation-elsewhere'
    )),
    job text CHECK (job IN ('create', 'resume', 'pause', 'destroy')),
    job_id uuid,
    job_claimed_until timestamptz,
    job_attempts integer NOT NULL DEFAULT 0 CHECK (job_attempts >= 0),
    FOREIGN KEY (project_id, agent_branch_id)
        REFERENCES agent_branches(project_id, id) ON DELETE CASCADE,
    CHECK ((state = 'ended') = (ended_at IS NOT NULL)),
    CHECK ((state = 'ended') = (end_cause IS NOT NULL)),
    CHECK ((state IN ('starting', 'running')) = (unpaused_at IS NOT NULL)),
    CHECK (reader_at IS NULL OR unpaused_at IS NOT NULL),
    CHECK (state <> 'running' OR setup = 'done'),
    CHECK ((job IS NULL) = (job_id IS NULL)),
    CHECK (job_claimed_until IS NULL OR job IS NOT NULL)
);

CREATE UNIQUE INDEX agent_branch_sandboxes_current ON agent_branch_sandboxes (agent_branch_id)
    WHERE state <> 'ended';
CREATE INDEX agent_branch_sandboxes_branch ON agent_branch_sandboxes (agent_branch_id);
CREATE INDEX agent_branch_sandboxes_trigger_session
    ON agent_branch_sandboxes (trigger_session_id);
CREATE INDEX agent_branch_sandboxes_jobs
    ON agent_branch_sandboxes (job_claimed_until NULLS FIRST, id)
    WHERE job IS NOT NULL;
CREATE INDEX agent_branch_sandboxes_unpaused ON agent_branch_sandboxes (project_id)
    WHERE state IN ('starting', 'running');

CREATE TABLE agent_sandbox_intervals (
    id uuid PRIMARY KEY,
    sandbox_id uuid NOT NULL REFERENCES agent_branch_sandboxes(id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL,
    ended_at timestamptz,
    charged_until timestamptz NOT NULL,
    CHECK (ended_at >= started_at),
    CHECK (charged_until >= started_at)
);

CREATE UNIQUE INDEX agent_sandbox_intervals_open ON agent_sandbox_intervals (sandbox_id)
    WHERE ended_at IS NULL;
CREATE INDEX agent_sandbox_intervals_sandbox ON agent_sandbox_intervals (sandbox_id, started_at);
CREATE INDEX agent_sandbox_intervals_due ON agent_sandbox_intervals (charged_until, id)
    WHERE ended_at IS NULL OR charged_until < ended_at;

CREATE FUNCTION mkc_agent_branch_sandbox_live_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(NEW.project_id, 'agent-branch', NEW.agent_branch_id, 0);
    RETURN NULL;
END;
$$;

CREATE TRIGGER agent_branch_sandboxes_live_notice_insert
AFTER INSERT ON agent_branch_sandboxes
FOR EACH ROW EXECUTE FUNCTION mkc_agent_branch_sandbox_live_notice();

CREATE TRIGGER agent_branch_sandboxes_live_notice_update
AFTER UPDATE ON agent_branch_sandboxes
FOR EACH ROW
WHEN (ROW(OLD.state, OLD.setup) IS DISTINCT FROM ROW(NEW.state, NEW.setup))
EXECUTE FUNCTION mkc_agent_branch_sandbox_live_notice();

ALTER TABLE agent_session_events
    DROP CONSTRAINT agent_session_events_kind_check,
    ALTER COLUMN actor_id DROP NOT NULL,
    ALTER COLUMN actor_name DROP NOT NULL,
    ADD COLUMN sandbox_cause text CHECK (sandbox_cause IN (
        'lost', 'start-branch-missing', 'clone-failed', 'start-failed', 'no-repository',
        'repository-not-selected', 'installation-missing', 'installation-suspended',
        'installation-disconnected', 'installation-elsewhere'
    )),
    ADD CONSTRAINT agent_session_events_kind_check
        CHECK (kind IN ('message', 'stop', 'sandbox')),
    ADD CONSTRAINT agent_session_events_sandbox_actor CHECK ((kind = 'sandbox') = (actor_id IS NULL)),
    ADD CONSTRAINT agent_session_events_sandbox_cause
        CHECK ((kind = 'sandbox') = (sandbox_cause IS NOT NULL));
