DROP TRIGGER agent_runner_commands_notice ON agent_runner_commands;
DROP FUNCTION mkc_agent_runner_command_notice();
DROP TABLE agent_runner_commands;

DELETE FROM agent_runner_states;

DROP INDEX agent_runner_states_sandbox;
ALTER TABLE agent_runner_states DROP COLUMN sandbox_id;

ALTER TABLE agent_sessions ADD COLUMN runner_id bytea UNIQUE;
ALTER TABLE agent_runner_states
    ADD CONSTRAINT agent_runner_states_runner_id_fkey
        FOREIGN KEY (runner_id) REFERENCES agent_sessions(runner_id) ON DELETE CASCADE;
