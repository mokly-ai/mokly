DROP TABLE agent_overage_reports;
DROP TABLE agent_pool_periods;
DROP TABLE agent_trial_credits;
DROP TABLE agent_usage_entries;

ALTER TABLE billing_subscriptions DROP COLUMN current_period_start;
ALTER TABLE organizations DROP COLUMN agent_overage_limit_usd;
