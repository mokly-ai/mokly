DROP INDEX agent_credit_holds_payer;

CREATE INDEX agent_credit_holds_trial_payer
    ON agent_credit_holds (payer_user_id, expires_at)
    WHERE trial;

ALTER TABLE agent_credit_holds
    DROP CONSTRAINT agent_credit_holds_credits,
    DROP COLUMN period_start,
    DROP COLUMN period_end,
    DROP COLUMN stripe_period,
    DROP COLUMN included_nanocents,
    DROP COLUMN overage_limit_cents;

DELETE FROM agent_credit_holds AS hold
WHERE NOT EXISTS (
    SELECT FROM organizations WHERE organizations.id = hold.organization_id
);

ALTER TABLE agent_credit_holds
    ADD CONSTRAINT agent_credit_holds_organization_id_fkey
    FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
