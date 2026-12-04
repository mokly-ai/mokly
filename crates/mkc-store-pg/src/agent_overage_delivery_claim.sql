WITH candidate AS (
    SELECT r.id, r.attempts, c.provider_customer_id
    FROM agent_overage_reports r
    LEFT JOIN billing_customers c ON c.organization_id = r.organization_id
    WHERE r.sent_at IS NULL AND r.failed_at IS NULL AND r.due_at <= $1
        AND (r.lease_until IS NULL OR r.lease_until <= $1)
    ORDER BY r.due_at, r.id
    FOR UPDATE OF r SKIP LOCKED
    LIMIT 1
)
UPDATE agent_overage_reports r
SET attempts = CASE WHEN candidate.attempts < $4 THEN candidate.attempts + 1 ELSE candidate.attempts END,
    first_attempt_at = COALESCE(r.first_attempt_at, $1),
    lease = $2, lease_until = $3
FROM candidate WHERE r.id = candidate.id
RETURNING r.id, candidate.provider_customer_id AS customer_id, r.cents, r.occurred_at,
    r.first_attempt_at, candidate.attempts AS previous_attempts
