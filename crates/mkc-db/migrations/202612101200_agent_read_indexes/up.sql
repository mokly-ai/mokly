CREATE INDEX agent_branches_newest ON agent_branches (project_id, created_at DESC, id DESC);
ALTER TABLE agent_turns ADD COLUMN start_order bigint GENERATED ALWAYS AS IDENTITY;
DROP INDEX agent_turns_session;
CREATE INDEX agent_turns_newest ON agent_turns (session_id, start_order DESC);
