ALTER TABLE agent_turns
    DROP CONSTRAINT agent_turns_end_receipt_pair,
    DROP COLUMN end_runner_id,
    DROP COLUMN end_receipt_id;
