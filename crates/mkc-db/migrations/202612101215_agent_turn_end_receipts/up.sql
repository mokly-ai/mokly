ALTER TABLE agent_turns
    ADD COLUMN end_runner_id bytea,
    ADD COLUMN end_receipt_id bigint,
    ADD CONSTRAINT agent_turns_end_receipt_pair
        CHECK ((end_runner_id IS NULL) = (end_receipt_id IS NULL));
