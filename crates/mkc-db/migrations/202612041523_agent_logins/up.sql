CREATE TABLE agent_logins (
    id uuid PRIMARY KEY,
    subject_kind text NOT NULL CHECK (subject_kind IN ('user', 'organization')),
    subject_id uuid NOT NULL,
    agent text NOT NULL CHECK (agent IN ('claude', 'codex')),
    kind text NOT NULL CHECK (kind IN ('subscription', 'api-key', 'endpoint')),
    secret_key_id text NOT NULL,
    secret bytea NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    user_id uuid GENERATED ALWAYS AS
        (CASE WHEN subject_kind = 'user' THEN subject_id END) STORED REFERENCES users ON DELETE CASCADE,
    organization_id uuid GENERATED ALWAYS AS
        (CASE WHEN subject_kind = 'organization' THEN subject_id END) STORED REFERENCES organizations ON DELETE CASCADE,
    UNIQUE (subject_kind, subject_id, agent),
    CONSTRAINT agent_logins_subscription_owner CHECK (kind <> 'subscription' OR subject_kind = 'user')
);

CREATE INDEX agent_logins_user ON agent_logins(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX agent_logins_organization ON agent_logins(organization_id) WHERE organization_id IS NOT NULL;
