WITH candidate AS (
    SELECT r.id, r.attempts, c.provider_customer_id, p.period_end
    FROM agent_overage_reports r
    JOIN organizations o ON o.id = r.organization_id
    JOIN agent_pool_periods p USING (organization_id, period_start)
    LEFT JOIN billing_customers c ON c.organization_id = r.organization_id
    WHERE r.sent_at IS NULL AND r.failed_at IS NULL
        AND (($4 IS NULL AND o.agent_overage_stopped_at IS NULL)
            OR ($4 = r.organization_id AND o.agent_overage_stopped_at IS NOT NULL))
        AND r.due_at <= LEAST($1, COALESCE(o.agent_overage_stopped_at, $1))
        AND (r.lease_until IS NULL OR r.lease_until <= $1)
    ORDER BY r.due_at, r.id
    LIMIT 1
    FOR UPDATE OF r SKIP LOCKED
    FOR SHARE OF o SKIP LOCKED
)
UPDATE agent_overage_reports r
SET attempts = candidate.attempts + 1,
    first_unknown_at = COALESCE(r.first_unknown_at, r.attempt_started_at),
    attempt_started_at = $1,
    lease = $2, lease_until = $3
FROM candidate WHERE r.id = candidate.id
RETURNING r.id, candidate.provider_customer_id AS customer_id, r.cents, r.occurred_at,
    candidate.period_end, r.first_unknown_at, r.attempt_started_at,
    candidate.attempts AS previous_attempts
