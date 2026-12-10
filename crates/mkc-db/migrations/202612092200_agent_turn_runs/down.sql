DROP TRIGGER agent_session_message_activity_live_notice ON agent_session_messages;
DROP TRIGGER agent_turn_stop_cause_live_notice ON agent_turns;
DROP FUNCTION mkc_agent_session_activity_notice();

DELETE FROM agent_session_events WHERE kind IN ('turn', 'text', 'reply', 'tool', 'subagent', 'turn-end');

ALTER TABLE agent_session_events
    DROP CONSTRAINT agent_session_events_turn_data,
    DROP CONSTRAINT agent_session_events_member_actor,
    DROP CONSTRAINT agent_session_events_kind_check,
    DROP COLUMN data,
    ADD CONSTRAINT agent_session_events_kind_check CHECK (kind IN ('message', 'stop', 'sandbox')),
    ADD CONSTRAINT agent_session_events_sandbox_actor CHECK ((kind = 'sandbox') = (actor_id IS NULL));

DROP INDEX agent_session_messages_waiting;
ALTER TABLE agent_session_messages
    DROP COLUMN dropped_at,
    DROP COLUMN turn_id,
    DROP COLUMN effort,
    DROP COLUMN model;

DROP INDEX agent_turns_running_sandbox;
DROP INDEX agent_turns_running_session;
DROP INDEX agent_turns_sandbox;
ALTER TABLE agent_turns
    DROP COLUMN stop_cause,
    DROP COLUMN effort,
    DROP COLUMN model,
    DROP COLUMN sandbox_id;
