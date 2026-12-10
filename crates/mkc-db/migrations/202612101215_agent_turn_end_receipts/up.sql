ALTER TABLE agent_runner_receipts ADD COLUMN ended_turn_id uuid;

CREATE INDEX agent_runner_receipts_ended_turn
    ON agent_runner_receipts (runner_id, ended_turn_id)
    WHERE ended_turn_id IS NOT NULL;
