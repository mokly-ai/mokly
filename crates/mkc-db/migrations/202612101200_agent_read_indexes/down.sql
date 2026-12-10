DROP INDEX agent_turns_newest;
CREATE INDEX agent_turns_session ON agent_turns (session_id);
DROP INDEX agent_branches_newest;
