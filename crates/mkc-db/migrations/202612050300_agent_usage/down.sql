DROP TABLE agent_overage_reports;
DROP TABLE agent_pool_periods;
DROP TABLE agent_trial_credits;
DROP TABLE agent_usage_entries;

ALTER TABLE billing_checkout_sessions DROP COLUMN overage_price_id;
ALTER TABLE billing_subscriptions
    DROP COLUMN overage_move_after,
    DROP COLUMN overage_item_meter_id,
    DROP COLUMN overage_item_price_id,
    DROP COLUMN overage_item_id,
    DROP COLUMN current_period_start;
ALTER TABLE organizations
    DROP COLUMN agent_overage_stopped_at,
    DROP COLUMN agent_overage_limit_usd;
