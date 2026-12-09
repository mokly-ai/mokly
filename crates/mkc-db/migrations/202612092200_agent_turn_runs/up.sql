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

WITH next_stop AS (
    SELECT session_id, message_id,
           min(sequence) FILTER (WHERE kind = 'stop') OVER (
               PARTITION BY session_id ORDER BY sequence DESC
               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
           ) AS stop_sequence
    FROM agent_session_events
)
UPDATE agent_session_messages AS message
SET dropped_at = stop.created_at
FROM next_stop
JOIN agent_session_events AS stop
    ON stop.session_id = next_stop.session_id AND stop.sequence = next_stop.stop_sequence
WHERE message.session_id = next_stop.session_id AND message.id = next_stop.message_id;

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
