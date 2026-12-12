-- A hold outlives a delete of its workspace, so that the answer of a trial
-- hold still spends its payer's trial credit, and its trial holds keep
-- counting against that credit until they end.
ALTER TABLE agent_credit_holds
    DROP CONSTRAINT agent_credit_holds_organization_id_fkey;

-- A pool hold from before this migration records no Team period, so the
-- usage record of its answer charges its turn's payer, as a record with no
-- hold does. Mokly credits are off in both stable overlays, so no
-- environment but a local one holds such a hold.
DELETE FROM agent_credit_holds WHERE NOT trial;

-- A pool hold records the Team period that it takes, with the pool's credits
-- and the overage limit that it counted, so that its answer charges them
-- after a change of the plan, the period, the Editor seats or the limit.
ALTER TABLE agent_credit_holds
    ADD COLUMN period_start timestamptz,
    ADD COLUMN period_end timestamptz,
    ADD COLUMN stripe_period boolean,
    ADD COLUMN included_nanocents bigint,
    ADD COLUMN overage_limit_cents bigint,
    ADD CONSTRAINT agent_credit_holds_credits CHECK (
        CASE
            WHEN trial THEN num_nonnulls(
                period_start, period_end, stripe_period, included_nanocents,
                overage_limit_cents
            ) = 0
            ELSE num_nulls(
                period_start, period_end, stripe_period, included_nanocents,
                overage_limit_cents
            ) = 0
                AND period_end > period_start
                AND included_nanocents >= 0
                AND overage_limit_cents >= 0
        END
    );

-- Each new hold prunes the payer's expired holds in any workspace, deleted
-- ones included, and sums the payer's trial holds.
DROP INDEX agent_credit_holds_trial_payer;

CREATE INDEX agent_credit_holds_payer
    ON agent_credit_holds (payer_user_id, expires_at);
