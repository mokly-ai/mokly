LOCK TABLE agent_runner_states IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE agent_runner_receipts
    ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY;

CREATE UNIQUE INDEX agent_runner_receipts_position ON agent_runner_receipts (runner_id, id);

CREATE TABLE agent_runner_cursors (
    runner_id bytea PRIMARY KEY REFERENCES agent_runner_states(runner_id) ON DELETE CASCADE,
    receipt_id bigint NOT NULL DEFAULT 0 CHECK (receipt_id >= 0)
);

INSERT INTO agent_runner_cursors (runner_id, receipt_id)
SELECT s.runner_id, COALESCE(MAX(r.id), 0)
FROM agent_runner_states s
LEFT JOIN agent_runner_receipts r ON r.runner_id = s.runner_id
GROUP BY s.runner_id;

CREATE TABLE agent_runner_child_threads (
    runner_id bytea NOT NULL REFERENCES agent_runner_states(runner_id) ON DELETE CASCADE,
    stream_id bytea NOT NULL,
    thread_id bytea NOT NULL,
    parent_thread bytea NOT NULL,
    session_id uuid NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    session_turn_id uuid NOT NULL REFERENCES agent_turns(id) ON DELETE CASCADE,
    thread_digest bytea GENERATED ALWAYS AS (sha256(
        int4send(octet_length(runner_id)) || runner_id ||
        int4send(octet_length(stream_id)) || stream_id ||
        int4send(octet_length(thread_id)) || thread_id
    )) STORED PRIMARY KEY
);

CREATE INDEX agent_runner_child_threads_runner ON agent_runner_child_threads (runner_id);
CREATE INDEX agent_runner_child_threads_session ON agent_runner_child_threads (session_id);
CREATE INDEX agent_runner_child_threads_turn ON agent_runner_child_threads (session_turn_id);

ALTER TABLE agent_branches ADD COLUMN commits bigint NOT NULL DEFAULT 0 CHECK (commits >= 0);

DROP TRIGGER agent_branches_live_notice_update ON agent_branches;
CREATE TRIGGER agent_branches_live_notice_update
AFTER UPDATE ON agent_branches
FOR EACH ROW
WHEN (
    ROW(OLD.id, OLD.project_id, OLD.name, OLD.start_branch, OLD.creator_id,
        OLD.creator_name, OLD.created_at, OLD.commits)
    IS DISTINCT FROM
    ROW(NEW.id, NEW.project_id, NEW.name, NEW.start_branch, NEW.creator_id,
        NEW.creator_name, NEW.created_at, NEW.commits)
)
EXECUTE FUNCTION mkc_agent_branch_live_notice();
