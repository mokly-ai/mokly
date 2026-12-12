DELETE FROM agent_session_events WHERE kind = 'sandbox';

ALTER TABLE agent_session_events
    DROP CONSTRAINT agent_session_events_sandbox_cause,
    DROP CONSTRAINT agent_session_events_sandbox_actor,
    DROP CONSTRAINT agent_session_events_kind_check,
    DROP COLUMN sandbox_cause,
    ALTER COLUMN actor_id SET NOT NULL,
    ALTER COLUMN actor_name SET NOT NULL,
    ADD CONSTRAINT agent_session_events_kind_check CHECK (kind IN ('message', 'stop'));

DROP TRIGGER agent_branch_sandboxes_live_notice_update ON agent_branch_sandboxes;
DROP TRIGGER agent_branch_sandboxes_live_notice_insert ON agent_branch_sandboxes;
DROP FUNCTION mkc_agent_branch_sandbox_live_notice();
DROP TABLE agent_sandbox_intervals;
DROP TABLE agent_branch_sandboxes;
