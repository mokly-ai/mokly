ALTER TABLE agent_sessions ADD COLUMN title_claimed_until timestamptz;

CREATE INDEX agent_sessions_untitled ON agent_sessions(created_at, id) WHERE title IS NULL;
