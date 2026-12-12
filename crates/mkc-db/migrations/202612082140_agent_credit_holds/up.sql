CREATE TABLE agent_credit_holds (
    request_id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    payer_user_id uuid NOT NULL,
    turn_id uuid NOT NULL,
    trial boolean NOT NULL,
    nanocents bigint NOT NULL CHECK (nanocents > 0),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX agent_credit_holds_organization
    ON agent_credit_holds (organization_id, expires_at);

CREATE INDEX agent_credit_holds_trial_payer
    ON agent_credit_holds (payer_user_id, expires_at)
    WHERE trial;
