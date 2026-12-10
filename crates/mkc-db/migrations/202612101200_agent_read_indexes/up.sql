CREATE INDEX agent_branches_newest ON agent_branches (project_id, created_at DESC, id DESC);
DROP INDEX agent_turns_session;
CREATE INDEX agent_turns_newest ON agent_turns (session_id, started_at DESC, id DESC);
