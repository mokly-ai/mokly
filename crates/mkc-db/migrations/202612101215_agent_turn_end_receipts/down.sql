DROP INDEX agent_runner_receipts_ended_turn;

ALTER TABLE agent_runner_receipts DROP COLUMN ended_turn_id;
