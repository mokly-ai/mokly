WITH eligible AS (
    SELECT r.id
    FROM agent_overage_reports r
    JOIN organizations o ON o.id = r.organization_id
    JOIN agent_pool_periods p USING (organization_id, period_start)
    WHERE r.sent_at IS NULL AND r.failed_at IS NOT NULL
        AND o.agent_overage_stopped_at IS NULL
        AND r.occurred_at >= $2
        AND (r.first_unknown_at IS NULL OR r.first_unknown_at > $3)
        AND p.period_end > $4
        AND r.last_failure IS DISTINCT FROM 'missed-invoice'
    FOR UPDATE OF r
    FOR SHARE OF o
)
UPDATE agent_overage_reports r
SET due_at = $1, failed_at = NULL, last_failure = NULL
FROM eligible WHERE r.id = eligible.id
