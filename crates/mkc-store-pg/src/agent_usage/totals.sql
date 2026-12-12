WITH totals AS (
    SELECT COALESCE(SUM(seconds), 0) AS seconds,
           COALESCE(SUM(pool_seconds), 0) AS pool_seconds,
           COALESCE(SUM(pool_nanocents), 0) AS pool_nanocents,
           COALESCE(SUM(overage_nanocents), 0) AS overage
    FROM agent_usage_entries
    WHERE organization_id = $1 AND occurred_at >= $2 AND occurred_at < $3
)
SELECT LEAST(seconds, 9223372036854775807)::bigint AS seconds,
       LEAST(pool_seconds, 9223372036854775807)::bigint AS pool_seconds,
       LEAST(pool_nanocents, 9223372036854775807)::bigint AS pool_nanocents,
       DIV(overage, 1000000000)::bigint AS overage_cents,
       MOD(overage, 1000000000)::bigint AS overage_remainder_nanocents
FROM totals
