ALTER TABLE agent_logins
    ADD COLUMN refused_at timestamptz,
    ADD COLUMN refusal text CHECK (refusal IN ('unauthorized', 'refresh-rejected')),
    ADD CONSTRAINT agent_logins_refusal_pair CHECK ((refused_at IS NULL) = (refusal IS NULL));
