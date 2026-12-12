ALTER TABLE agent_logins
    DROP CONSTRAINT agent_logins_refusal_pair,
    DROP COLUMN refusal,
    DROP COLUMN refused_at;
