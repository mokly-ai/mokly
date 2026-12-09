DROP TABLE agent_turn_github_tokens;

DROP INDEX agent_turns_github_grant;
DROP INDEX agent_turns_token_digest;
ALTER TABLE agent_turns DROP COLUMN github_grant_id;
