WITH parts AS (
    SELECT bytes, row_number() OVER (ORDER BY position) AS sequence
    FROM (VALUES (1, $5::bytea), (2, $6::bytea)) AS part(position, bytes)
    WHERE octet_length(bytes) > 0
), allocated AS (
    UPDATE builds SET
        log_sequence = log_sequence + (SELECT count(*) FROM parts),
        publish_stdout_offset = CASE WHEN $4 = 'stdout'
            THEN COALESCE($9, publish_stdout_offset) ELSE publish_stdout_offset END,
        publish_stderr_offset = CASE WHEN $4 = 'stderr'
            THEN COALESCE($9, publish_stderr_offset) ELSE publish_stderr_offset END
    WHERE id = $1 AND attempt_operation_id = $2
        AND ($8::bigint IS NULL OR $8 = CASE $4
            WHEN 'stdout' THEN COALESCE(publish_stdout_offset, 0)
            WHEN 'stderr' THEN COALESCE(publish_stderr_offset, 0)
        END)
    RETURNING id, attempt, log_sequence - (SELECT count(*) FROM parts) AS previous_sequence
)
INSERT INTO build_log_chunks (build_id, sequence, attempt, step, stream, bytes, created_at)
SELECT allocated.id, allocated.previous_sequence + parts.sequence, allocated.attempt,
       $3, $4, parts.bytes, $7
FROM allocated CROSS JOIN parts
