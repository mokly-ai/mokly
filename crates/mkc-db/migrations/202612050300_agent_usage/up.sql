ALTER TABLE organizations
    ADD COLUMN agent_overage_limit_usd integer NOT NULL DEFAULT 0
    CHECK (agent_overage_limit_usd >= 0),
    ADD COLUMN agent_overage_stopped_at timestamptz;

ALTER TABLE billing_subscriptions
    ADD COLUMN current_period_start timestamptz,
    ADD COLUMN overage_item_id text,
    ADD COLUMN overage_item_price_id text,
    ADD COLUMN overage_item_meter_id text,
    ADD COLUMN overage_move_after timestamptz;

ALTER TABLE billing_checkout_sessions ADD COLUMN overage_price_id text;

CREATE TABLE agent_usage_entries (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    occurred_at timestamptz NOT NULL,
    kind text NOT NULL CHECK (kind IN ('model', 'sandbox')),
    turn_id text,
    login_id text,
    payer_user_id uuid,
    model text,
    input_tokens bigint,
    output_tokens bigint,
    cache_read_tokens bigint,
    cache_write_tokens bigint,
    cache_write_1h_tokens bigint,
    provider_usage text,
    partial boolean,
    cost_nanocents bigint NOT NULL CHECK (cost_nanocents >= 0),
    agent_branch_id uuid,
    sandbox_interval_id uuid,
    seconds bigint CHECK (seconds >= 0),
    pool_seconds bigint NOT NULL DEFAULT 0 CHECK (pool_seconds >= 0),
    pool_nanocents bigint NOT NULL DEFAULT 0 CHECK (pool_nanocents >= 0),
    trial_nanocents bigint NOT NULL DEFAULT 0 CHECK (trial_nanocents >= 0),
    overage_nanocents bigint NOT NULL DEFAULT 0 CHECK (overage_nanocents >= 0),
    absorbed_nanocents bigint NOT NULL DEFAULT 0 CHECK (absorbed_nanocents >= 0)
);

CREATE INDEX agent_usage_entries_organization_time
    ON agent_usage_entries (organization_id, occurred_at);

CREATE INDEX agent_usage_entries_sandbox_interval
    ON agent_usage_entries (organization_id, sandbox_interval_id, occurred_at)
    WHERE sandbox_interval_id IS NOT NULL;

CREATE TABLE agent_trial_credits (
    user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    spent_nanocents bigint NOT NULL DEFAULT 0 CHECK (spent_nanocents >= 0)
);

CREATE TABLE agent_pool_periods (
    organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    period_start timestamptz NOT NULL,
    period_end timestamptz NOT NULL CHECK (period_end > period_start),
    stripe_period boolean NOT NULL DEFAULT false,
    included_seconds bigint NOT NULL CHECK (included_seconds >= 0),
    included_nanocents bigint NOT NULL CHECK (included_nanocents >= 0),
    reported_cents bigint NOT NULL DEFAULT 0 CHECK (reported_cents >= 0),
    PRIMARY KEY (organization_id, period_start)
);

CREATE TABLE agent_overage_reports (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL,
    period_start timestamptz NOT NULL,
    cents bigint NOT NULL CHECK (cents > 0),
    occurred_at timestamptz NOT NULL,
    sent_at timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    due_at timestamptz NOT NULL,
    first_unknown_at timestamptz,
    attempt_started_at timestamptz,
    lease uuid,
    lease_until timestamptz,
    failed_at timestamptz,
    last_failure text,
    FOREIGN KEY (organization_id, period_start)
        REFERENCES agent_pool_periods (organization_id, period_start) ON DELETE CASCADE
);

CREATE INDEX agent_overage_reports_due ON agent_overage_reports (due_at, id)
    WHERE sent_at IS NULL AND failed_at IS NULL;
