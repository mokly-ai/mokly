DELETE FROM agent_turns;

ALTER TABLE agent_turns
    ADD COLUMN sandbox_id uuid NOT NULL REFERENCES agent_branch_sandboxes(id) ON DELETE CASCADE,
    ADD COLUMN model text NOT NULL CHECK (model IN ('opus', 'sonnet', 'haiku')),
    ADD COLUMN effort text NOT NULL CHECK (effort IN ('low', 'medium', 'high', 'xhigh', 'max')),
    ADD COLUMN stop_cause text CHECK (stop_cause IN ('member', 'time-limit', 'minutes', 'credits'));

CREATE INDEX agent_turns_sandbox ON agent_turns (sandbox_id);
CREATE INDEX agent_turns_running_session ON agent_turns (session_id, started_at DESC, id DESC)
    WHERE ended_at IS NULL;
CREATE INDEX agent_turns_running_sandbox ON agent_turns (sandbox_id, id)
    WHERE ended_at IS NULL;

ALTER TABLE agent_session_messages
    ADD COLUMN model text NOT NULL DEFAULT 'opus' CHECK (model IN ('opus', 'sonnet', 'haiku')),
    ADD COLUMN effort text NOT NULL DEFAULT 'high'
        CHECK (effort IN ('low', 'medium', 'high', 'xhigh', 'max')),
    ADD COLUMN turn_id uuid,
    ADD COLUMN dropped_at timestamptz;

UPDATE agent_session_messages AS message
SET dropped_at = COALESCE(
    (SELECT event.created_at FROM agent_session_events AS event
     WHERE event.session_id = message.session_id AND event.message_id = message.id),
    CURRENT_TIMESTAMP
);

CREATE INDEX agent_session_messages_waiting ON agent_session_messages (session_id, id)
    WHERE turn_id IS NULL AND dropped_at IS NULL;

ALTER TABLE agent_session_events
    DROP CONSTRAINT agent_session_events_kind_check,
    DROP CONSTRAINT agent_session_events_sandbox_actor,
    ADD COLUMN data jsonb,
    ADD CONSTRAINT agent_session_events_kind_check
        CHECK (kind IN ('message', 'stop', 'sandbox', 'turn', 'text', 'reply', 'tool', 'subagent', 'turn-end')),
    ADD CONSTRAINT agent_session_events_member_actor
        CHECK ((kind IN ('message', 'stop')) = (actor_id IS NOT NULL)),
    ADD CONSTRAINT agent_session_events_turn_data
        CHECK ((kind IN ('turn', 'text', 'reply', 'tool', 'subagent', 'turn-end')) = (data IS NOT NULL));

CREATE FUNCTION mkc_agent_session_activity_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(project_id, 'agent-session', id, last_sequence)
    FROM agent_sessions WHERE id = NEW.session_id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER agent_turn_stop_cause_live_notice
AFTER UPDATE OF stop_cause ON agent_turns
FOR EACH ROW WHEN (OLD.stop_cause IS DISTINCT FROM NEW.stop_cause)
EXECUTE FUNCTION mkc_agent_session_activity_notice();

CREATE TRIGGER agent_session_message_activity_live_notice
AFTER UPDATE OF turn_id, dropped_at ON agent_session_messages
FOR EACH ROW WHEN (
    OLD.dropped_at IS NULL AND (
        (OLD.turn_id IS NULL AND NEW.dropped_at IS NOT NULL) OR
        (OLD.turn_id IS NOT NULL AND NEW.turn_id IS NULL AND NEW.dropped_at IS NULL)
    )
)
EXECUTE FUNCTION mkc_agent_session_activity_notice();
