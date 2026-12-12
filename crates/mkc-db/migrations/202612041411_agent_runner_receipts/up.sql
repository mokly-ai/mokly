CREATE TABLE agent_runner_states (
    runner_id bytea PRIMARY KEY REFERENCES agent_sessions(runner_id) ON DELETE CASCADE,
    state json NOT NULL
);

CREATE TABLE agent_runner_receipts (
    runner_id bytea NOT NULL REFERENCES agent_runner_states(runner_id) ON DELETE CASCADE,
    stream_id bytea NOT NULL,
    event_number bigint NOT NULL CHECK (event_number BETWEEN 1 AND 9007199254740991),
    receipt json NOT NULL,
    PRIMARY KEY (runner_id, stream_id, event_number)
);
