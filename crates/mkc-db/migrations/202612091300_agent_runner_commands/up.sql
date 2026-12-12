DELETE FROM agent_runner_states;

ALTER TABLE agent_runner_states DROP CONSTRAINT agent_runner_states_runner_id_fkey;
ALTER TABLE agent_sessions DROP COLUMN runner_id;

ALTER TABLE agent_runner_states
    ADD COLUMN sandbox_id uuid NOT NULL REFERENCES agent_branch_sandboxes(id) ON DELETE CASCADE;
CREATE INDEX agent_runner_states_sandbox ON agent_runner_states (sandbox_id);

CREATE TABLE agent_runner_commands (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sandbox_id uuid NOT NULL REFERENCES agent_branch_sandboxes(id) ON DELETE CASCADE,
    command_id text NOT NULL CHECK (command_id <> ''),
    turn_id text NOT NULL CHECK (turn_id <> ''),
    secret_key_id text NOT NULL CHECK (secret_key_id <> ''),
    sealed bytea NOT NULL,
    created_at timestamptz NOT NULL,
    UNIQUE (sandbox_id, command_id)
);

CREATE INDEX agent_runner_commands_turn ON agent_runner_commands (sandbox_id, turn_id);

CREATE FUNCTION mkc_agent_runner_command_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM pg_notify('mkc_runner_command', NEW.sandbox_id::text);
    RETURN NULL;
END;
$$;

CREATE TRIGGER agent_runner_commands_notice
AFTER INSERT ON agent_runner_commands
FOR EACH ROW EXECUTE FUNCTION mkc_agent_runner_command_notice();
